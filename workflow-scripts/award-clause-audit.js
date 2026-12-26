export const meta = {
  name: 'award-clause-audit',
  description: 'One verdict per clause of the award, derived inward from the clause text; merged into a deduped, prioritized work list',
  phases: [
    { title: 'Audit',      detail: 'one auditor per group of award sections, every clause verdicted' },
    { title: 'Synthesize', detail: 'merge verdicts, dedupe the proposed work, prioritize by what underpays' },
  ],
}

// Method: awards/clause-audit-workflow.md. Started by skills/award-clause-audit/SKILL.md with
// args = the object af-award-clauses wrote to workflow-args.json:
//   { award, service, suites, groups: [{ sections, clauses: [ids], file }], appDoes?: [text], maxGroups? }
// appDoes: what the calling app does itself (from .autofeature/awards/app-does.txt, read by
// af-award-clauses), so a duty met there is judged as met and not reported as a gap.
// The clause text is NOT in args: each auditor reads its group's file.
//
// Some runs deliver `args` as the raw JSON text even when the caller passed an object. Parsing here
// is what keeps a complete audit from silently auditing zero clauses.
let A = args || {}
if (typeof A === 'string') {
  try { A = JSON.parse(A) } catch (e) { throw new Error('award-clause-audit: args must be a JSON object with the fields listed above, not plain text.') }
}
const AWARD  = A.award
const SVC    = A.service
const SUITES = A.suites
const ALL_GROUPS = A.groups || []
const APP_DOES = A.appDoes || []

// A safety limit, not a sample: a whole award is about ten groups at the default group size.
// Anything the limit cuts is logged, returned, and listed first in the report.
const MAX_GROUPS = A.maxGroups || 80
const GROUPS = ALL_GROUPS.slice(0, MAX_GROUPS)
const cutGroups = ALL_GROUPS.slice(MAX_GROUPS)
const cutByLimit = cutGroups.flatMap((g) => g.clauses)
if (cutGroups.length) log(`CUT BY THE LIMIT: ${cutGroups.length} group(s), ${cutByLimit.length} clause(s), were not audited (maxGroups ${MAX_GROUPS}).`)

const VERDICTS = ['tested', 'modelled_untested', 'covered_not_applicable', 'gap', 'mismodelled']

const CLAUSE_SCHEMA = {
  type: 'object',
  required: ['clauses'],
  properties: {
    clauses: {
      type: 'array',
      items: {
        type: 'object',
        required: ['clause', 'category', 'evidence'],
        properties: {
          clause: { type: 'string' },
          title: { type: 'string' },
          category: { type: 'string', enum: VERDICTS },
          evidence: {
            type: 'string',
            description: 'file:line, or the test file + the exact describe/it, proving the verdict. ' +
              'For covered_not_applicable: what IN THE CLAUSE TEXT makes it unactionable, in your own words.',
          },
          proposed_test: {
            type: ['string', 'null'],
            description: 'for modelled_untested/gap: one concrete test — which file, what input, what assertion',
          },
        },
      },
    },
  },
}

const SYNTH_SCHEMA = {
  type: 'object',
  required: ['counts', 'defects', 'test_plan'],
  properties: {
    counts: { type: 'object', additionalProperties: { type: 'number' } },
    defects: {
      type: 'array',
      items: {
        type: 'object', required: ['clause', 'summary'],
        properties: {
          clause: { type: 'string' },
          summary: { type: 'string' },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
      },
    },
    test_plan: {
      type: 'array',
      items: {
        type: 'object', required: ['file', 'clauses', 'description'],
        properties: {
          file: { type: 'string' },
          clauses: { type: 'array', items: { type: 'string' } },
          description: { type: 'string' },
          priority: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
      },
    },
    summary: { type: 'string' },
  },
}

// The two judging rules that make the verdicts trustworthy (the ledger is not evidence for itself;
// a citation is not a test) are explained in awards/clause-audit-workflow.md.
const auditorPrompt = (g) => `You are auditing the ${AWARD} modern award against its implementation in ` +
  `rosterio-compliance-service, for CLAUSE-LEVEL COVERAGE. Your sections: ${g.sections.join(', ')} ` +
  `(${g.clauses.length} clauses).\n\n` +
  `Read ${g.file}. It holds, for your sections only:\n` +
  `- clauses: every clause id, heading, and its VERBATIM award text, mirrored from the Commission's own ` +
  `publication into fwc_clause\n` +
  `- coverage: the service's rule_coverage ledger row for that clause (status: modelled | partial | ` +
  `not_modelled | not_applicable, with a note), or null where the ledger has no row for it at all\n` +
  `- rules: every rule_* row citing that clause, with its columns. A row whose operative_to is not null ` +
  `is a CLOSED historical reading and is not current coverage.\n` +
  `- tests: which test files textually mention the clause — a HINT, not proof.\n\n` +
  `Also read ${SUITES} — every test file in the repo with its describe/it strings.\n\n` +
  `The service repo is at ${SVC}. You may and should grep and read its test/ and src/ directories to ` +
  `check claims. You are expected to open files, not to reason from the index.\n\n` +
  `For EVERY clause in your file — no silent skips, output exactly ${g.clauses.length} entries, one per ` +
  `clause id — assign exactly one category:\n\n` +
  `- tested: the obligation is modelled AND at least one test ASSERTS the behaviour — engine output, an ` +
  `API response, or a property of the loaded data. A row existing is not an assertion. Evidence: the ` +
  `test file and the specific describe/it, which you opened.\n` +
  `- modelled_untested: modelled (rule rows exist, the engine acts on it) but nothing exercises the ` +
  `behaviour. Propose ONE concrete test: the target file (an existing golden file where it fits, else a ` +
  `new one), the input situation, the assertion.\n` +
  `- covered_not_applicable: the clause text genuinely contains nothing a rostering or payroll system ` +
  `can act on — definitions, dispute resolution, consultation procedure, a heading carrying no prose.\n` +
  `- gap: the clause imposes an obligation the service should model and does not.\n` +
  `- mismodelled: what is modelled CONTRADICTS the clause text. Quote both sides.\n\n` +
  `Judging rules, each of which exists because ignoring it produced a wrong answer before:\n\n` +
  `1. THE LEDGER IS NOT EVIDENCE FOR ITSELF. You are shown rule_coverage.status as context, and it is a ` +
  `disposition somebody wrote, not a fact about the code. Several of its notes assert that the engine ` +
  `acts on a clause without anyone having checked that it does, and for five clauses that was false. ` +
  `Never return covered_not_applicable because the ledger says not_applicable. Return it only if you ` +
  `read the clause text and can say WHAT ABOUT THE TEXT makes it unactionable. If the text carries a ` +
  `real obligation, the verdict is gap or mismodelled no matter what the ledger says — and a clause ` +
  `with coverage: null is not thereby out of scope; it is a clause the ledger never saw.\n\n` +
  `2. A CITATION IS NOT A TEST. The tests index is grep output. A clause named in a block comment, in a ` +
  `test that is about something else, or in a note string, is not a clause with a test. Open the file ` +
  `and find the assertion, or the verdict is not 'tested'.\n\n` +
  `3. A parent heading whose children you have judged individually is covered_not_applicable with ` +
  `evidence "container heading, no prose of its own" — judge the leaf clauses, not the heading.\n\n` +
  `4. Schedule rate rows: the published-rates and pay-guide suites price every fwc_penalty and ` +
  `fwc_classification row to the cent, so a schedule rate backed by those suites is 'tested'. Say which ` +
  `suite rather than demanding a bespoke test.\n\n` +
  `5. Do NOT propose tests for judgement-only facts — whether an agreement was genuine, whether a ` +
  `direction was reasonable. But a MISSING CAPTURE FIELD is a gap, not a judgement: say which field or ` +
  `channel would carry the fact (the employee-facts list, a RequiredInput a finding raises, or a named ` +
  `new record).\n\n` +
  `6. SOME DUTIES ARE MET BY THE CALLING APP, not by this service. ` +
  (APP_DOES.length ? `What the app does, as its owners describe it:\n${APP_DOES.map((x) => `- ${x}`).join('\n')}\n` : `Nobody has listed what the app does for this run. `) +
  `A clause met by the app is covered when the service's own coverage note says so and names what the app ` +
  `does ("the calling app does this: ..."); judge it tested or covered_not_applicable on that note, and ` +
  `say so in evidence. Where no note says it, the verdict is gap, and the evidence says the note is ` +
  `missing: a duty met elsewhere that nothing here records is one the next reader cannot find. A note ` +
  `that says the ENGINE does something must be borne out by a rule, a route or a test you opened.\n\n` +
  `Return via StructuredOutput: {clauses: [{clause, title, category, evidence, proposed_test}]}.`

phase('Audit')
const results = await parallel(GROUPS.map((g) => () =>
  agent(auditorPrompt(g), { label: `audit:${g.sections.join(',')}`, phase: 'Audit', schema: CLAUSE_SCHEMA, model: 'sonnet' })
))

// A group whose auditor died resolves to null. Filtering the nulls away drops every clause in that
// group and leaves a run that reads as complete. Losing a group silently is the precise defect this
// command exists to expose, so it is accounted for by name instead.
const lostGroups = GROUPS.filter((_, i) => !results[i]).map((g) => g.sections.join(','))

// One verdict per clause, checked rather than requested. Duplicates keep the FIRST and are
// reported, because a second verdict on the same clause means the auditor changed its mind
// without saying so and both readings deserve a look.
const seen = new Map()
const duplicates = []
for (const r of results) {
  if (!r) continue
  for (const c of r.clauses || []) {
    if (seen.has(c.clause)) { duplicates.push(c.clause); continue }
    seen.set(c.clause, c)
  }
}

const expected = GROUPS.flatMap((g) => g.clauses)
const expectedSet = new Set(expected)
const unverdicted = expected.filter((c) => !seen.has(c))
const unexpected = [...seen.keys()].filter((c) => !expectedSet.has(c))
const all = expected.filter((c) => seen.has(c)).map((c) => seen.get(c))

const counts = VERDICTS.reduce((acc, v) => ({ ...acc, [v]: all.filter((c) => c.category === v).length }), {})

log(`${all.length}/${expected.length} clauses verdicted across ${results.filter(Boolean).length}/${GROUPS.length} auditors. ` +
  `${JSON.stringify(counts)}`)
if (lostGroups.length) log(`AUDITOR FAILED for section group(s): ${lostGroups.join(' | ')} — their clauses are unverdicted, not clean.`)
if (unverdicted.length) log(`${unverdicted.length} clause(s) got NO verdict: ${unverdicted.join(', ')}`)
if (unexpected.length) log(`${unexpected.length} verdict(s) name a clause that is not in the award's enumeration: ${unexpected.join(', ')}`)
if (duplicates.length) log(`${duplicates.length} clause(s) were verdicted twice; the first was kept: ${duplicates.join(', ')}`)

phase('Synthesize')
const synthesis = all.length === 0 ? null : await agent(`You are synthesizing a clause-level coverage audit of ${AWARD} as ` +
  `implemented in rosterio-compliance-service. Here are ${all.length} per-clause verdicts ` +
  `(categories: ${VERDICTS.join(' / ')}):\n\n${JSON.stringify(all)}\n\n` +
  `Produce:\n` +
  `1. counts — verdicts per category.\n` +
  `2. defects — every 'mismodelled' and every 'gap', deduped, each with a one-line summary and a ` +
  `severity. HIGH = it affects pay or refuses a lawful roster; medium = wrong metadata or citation; ` +
  `low = cosmetic. Order by what UNDERPAYS first: a missing penalty reaches a payslip and nobody ` +
  `notices, which is worse than a missing check that stops a roster loudly.\n` +
  `3. test_plan — merge the proposed_test entries of every modelled_untested and gap clause into a ` +
  `DEDUPED, ordered work list: group clauses belonging in the same test file into one entry (file, ` +
  `clauses[], description of the situations and assertions, priority). Prefer extending existing golden ` +
  `files in ${SVC}/test/golden/ over new files. High priority = pay-affecting behaviour with no test; ` +
  `low = record-keeping and consultation process rules.\n` +
  `4. summary — five sentences a maintainer can act on.\n\n` +
  `Sanity-check the verdicts as you merge, do not just tally them:\n` +
  `- A clause marked covered_not_applicable whose title or evidence involves money or rostering — ` +
  `rates, penalties, loadings, overtime, breaks, leave, rosters, allowances — goes in defects as ` +
  `'verify manually', not into the not-applicable count. That verdict is the one that ends an enquiry, ` +
  `so a doubtful one costs more than a doubtful gap.\n` +
  `- Evidence that cites the coverage ledger rather than the clause text or a file is not evidence. ` +
  `Flag the clause instead of accepting the verdict.\n` +
  `- A 'tested' verdict whose evidence names a file but no describe/it has not been checked. Flag it.\n\n` +
  `Return via StructuredOutput.`,
  { label: 'synthesize', phase: 'Synthesize', schema: SYNTH_SCHEMA, model: 'sonnet', effort: 'high' })
if (all.length && !synthesis) log('The synthesizer did not return. The verdicts are in the result; the defect list and test plan are not.')

// ---------- the finished report, built here so the turn after the workflow only saves and prints ----------
const L = []
const list = (xs, f) => { if (!xs.length) L.push('- none'); xs.forEach((x) => L.push(`- ${f(x)}`)) }
L.push(`## Clause audit: ${AWARD}`, '')
if (cutByLimit.length || lostGroups.length || unverdicted.length || unexpected.length || duplicates.length) {
  L.push('### Not audited (read this first)', '')
  if (cutByLimit.length) L.push(`**Cut by the limit** (maxGroups ${MAX_GROUPS}): sections ${cutGroups.map((g) => g.sections.join(',')).join(' | ')}, ${cutByLimit.length} clause(s): ${cutByLimit.join(', ')}`)
  if (lostGroups.length) L.push(`**Lost groups** (the auditor failed): ${lostGroups.join(' | ')}`)
  if (unverdicted.length) L.push(`**Unverdicted** (${unverdicted.length}): ${unverdicted.join(', ')}. Re-run those sections scoped before quoting a total.`)
  if (unexpected.length) L.push(`**Unexpected** verdicts naming a clause not in the enumeration: ${unexpected.join(', ')}`)
  if (duplicates.length) L.push(`**Duplicates** (first kept): ${duplicates.join(', ')}`)
  L.push('')
}
const defects = synthesis ? synthesis.defects || [] : []
const sev = (s) => defects.filter((d) => (d.severity || 'medium') === s)
L.push(`### Gaps and defects, high severity (${sev('high').length})`, '')
list(sev('high'), (d) => `cl ${d.clause}: ${d.summary}`)
const mis = all.filter((c) => c.category === 'mismodelled')
L.push('', `### Mismodelled (${mis.length}). Cross-check with /autofeature:award-verify scoped to the clause before acting.`, '')
list(mis, (c) => `cl ${c.clause}: ${c.evidence}`)
L.push('', `### Other defects, medium or low (${sev('medium').length + sev('low').length})`, '')
list([...sev('medium'), ...sev('low')], (d) => `[${d.severity || 'medium'}] cl ${d.clause}: ${d.summary}`)
L.push('', `### Test plan (proposals, not instructions)`, '')
list(synthesis ? synthesis.test_plan || [] : [], (t) => `[${t.priority || 'medium'}] ${t.file} (cl ${t.clauses.join(', ')}): ${t.description}`)
if (!synthesis) L.push('- The synthesizer did not return, so there is no merged defect list or test plan.')
L.push('', '### Coverage of this run', '',
  `${all.length} of ${expected.length + cutByLimit.length} clauses handed in got a verdict: ` +
  `${counts.tested} tested / ${counts.covered_not_applicable} not-applicable / ${counts.modelled_untested} modelled-untested / ` +
  `${counts.gap} gaps / ${counts.mismodelled} mismodelled.`)
if (synthesis && synthesis.summary) L.push('', synthesis.summary)

return {
  award: AWARD,
  clausesExpected: expected.length,
  clausesVerdicted: all.length,
  counts,
  cutByLimit,
  unverdicted,
  unexpected,
  duplicates,
  lostGroups,
  verdicts: all,
  synthesis,
  report: L.join('\n'),
}
