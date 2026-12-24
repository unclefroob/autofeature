export const meta = {
  name: 'award-map-clauses',
  description: 'Expressiveness triage for award-map Step 4: one opus agent per clause family, every clause and sub-clause given exactly one of six values, checked in code',
  phases: [
    { title: 'Triage', detail: 'one agent per clause family, a value for every clause it was given' },
  ],
}

// Started by skills/award-map/SKILL.md Step 4 with args =
//   { award, service, ruleTables, textFile, shapeFile,
//     nearest?: { award, files: [paths], note? },
//     families: [{ name, clauses: [ids], nearest?: { award, files, note } }], maxFamilies? }
// `nearest` is the already-mapped award whose clauses are most like this one's, with the files a
// triage agent reads first. A family's own `nearest` beats the run's.
// ruleTables, textFile and shapeFile are paths the agents read; a workflow script has no file access.
let A = args || {}
if (typeof A === 'string') {
  try { A = JSON.parse(A) } catch (e) { throw new Error('award-map-clauses: args must be a JSON object with the fields listed above, not plain text.') }
}
const AWARD = A.award
const SVC = A.service
const ALL_FAMILIES = A.families || []

// A safety limit, not a sample: an award has a few dozen families. Anything cut is logged,
// returned, and listed first in the report, and Step 4 stops on it.
const MAX_FAMILIES = A.maxFamilies || 120
const FAMILIES = ALL_FAMILIES.slice(0, MAX_FAMILIES)
const cutFamilies = ALL_FAMILIES.slice(MAX_FAMILIES)
const cutByLimit = cutFamilies.flatMap((f) => f.clauses)
if (cutFamilies.length) log(`CUT BY THE LIMIT: ${cutFamilies.length} famil(ies), ${cutByLimit.length} clause(s), were not triaged (maxFamilies ${MAX_FAMILIES}).`)

const VALUES = ['expressible', 'needs_capability', 'refuse', 'not_applicable', 'evidence', 'open_reading']

const TRIAGE_SCHEMA = {
  type: 'object',
  required: ['clauses'],
  properties: {
    clauses: {
      type: 'array',
      items: {
        type: 'object',
        required: ['clause', 'value', 'quote', 'detail'],
        properties: {
          clause: { type: 'string', description: 'the clause or sub-clause id, exactly as given' },
          value: { type: 'string', enum: VALUES },
          quote: { type: 'string', description: 'the sentence of the award this verdict turns on, verbatim' },
          detail: {
            type: 'string',
            description: 'expressible: which table and which fields say it. needs_capability: what field or ' +
              'kind is missing and what building it costs (column, migration, schema-drift test). refuse: why ' +
              'it cannot be modelled faithfully and what the API returns instead. not_applicable: what makes it ' +
              'nothing to act on. evidence: the obligation the employer must DO. open_reading: the two readings.',
          },
          destination: {
            type: ['string', 'null'],
            description: 'open_reading only: the interpretation setting it becomes in docs/interpretation-settings.md, ' +
              'and its conservative default',
          },
        },
      },
    },
    sharedCodeDefects: {
      type: 'array', items: { type: 'string' },
      description: 'defects in shared code or an already-shipped award that this award\'s shape revealed. ' +
        'They ship first and separately; they are not needs_capability.',
    },
  },
}

// Pointing each agent at the nearest mapped award is what keeps its words and kinds in use. Without
// it, agents on MA000009 proposed new kinds and new readings for clauses Restaurant already had in the
// same words, and each had to be found and folded back.
const nearestBlock = (f) => {
  const n = f.nearest || A.nearest
  if (!n || !n.award) return ''
  return `THE NEAREST MAPPED AWARD is ${n.award}. Before giving needs_capability, open_reading or a new kind, ` +
    `find this clause's counterpart there and read what was built:\n${(n.files || []).map((x) => `- ${x}`).join('\n')}\n` +
    (n.note ? `${n.note}\n` : '') +
    `A clause in the same words has the same answer: the same table, kind, trigger, reading and evidence kind. ` +
    `Say in detail which file and row it follows, and what is different. Propose a new kind or reading only ` +
    `where the words differ in a way that changes pay, a finding or a record.\n\n`
}

const prompt = (f) => `You are triaging the ${AWARD} modern award for mapping into rosterio-compliance-service ` +
  `(at ${SVC}). Your clause family: ${f.name}, ${f.clauses.length} clause and sub-clause id(s):\n` +
  `${f.clauses.join(', ')}\n\n` +
  `Read first:\n` +
  `- ${A.ruleTables}: what the rule vocabulary can and cannot say. Its CHECK-constrained lists are closed.\n` +
  `- ${A.textFile}: the award text as fetched. Read the text of every id above from it.\n` +
  `- ${A.shapeFile}: the Step 3 shape of the Commission's extract (named conditions, classifications, ` +
  `allowances, unpriced rows), recorded in the state file.\n\n` +
  nearestBlock(f) +
  `Give EVERY id above exactly one value, and no id that is not in the list:\n` +
  `- expressible: say which table and which fields express it.\n` +
  `- needs_capability: say what field or kind is missing and what building it costs. A capability owes a ` +
  `column, a file in db/migrations/ and a passing test/schema-drift.test.ts, not just the column.\n` +
  `- refuse: why it cannot be modelled faithfully, and what the API returns instead.\n` +
  `- not_applicable: it names the instrument, defines terms, or is otherwise nothing to act on.\n` +
  `- evidence: an obligation the employer must DO rather than pay, so an evidence contract.\n` +
  `- open_reading: genuinely ambiguous, so a per-employer interpretation setting. Give it a destination in ` +
  `docs/interpretation-settings.md: only a rule which can name the breaching day may carry a pay ` +
  `consequence, and the setting defaults to the conservative reading.\n\n` +
  `Never approximate a closed vocabulary. An award needing a value that does not exist is needs_capability ` +
  `or refuse, never bent into the nearest existing value. Every entry quotes the sentence it turns on. ` +
  `"We don't hold that data" is a design task, not a refusal: name the channel that would carry the fact ` +
  `(the employee-facts list, a RequiredInput a finding raises, or a named new record).\n\n` +
  `If this award's shape shows a defect in shared code or in an award already shipped, list it in ` +
  `sharedCodeDefects; it ships separately and first. Name the file and function, the award it is live on, ` +
  `and the input that would show it. It is a suspicion until somebody runs that input.\n\n` +
  `Return via StructuredOutput.`

phase('Triage')
const results = await parallel(FAMILIES.map((f) => () =>
  agent(prompt(f), { label: `triage:${f.name}`, phase: 'Triage', schema: TRIAGE_SCHEMA, model: 'opus' })
))

// The same arithmetic the clause audit does, for the same reason: asking for "every clause" in a
// prompt and trusting the answer is not a check. A family whose agent died resolves to null and is
// named, not filtered away.
const lostFamilies = FAMILIES.filter((_, i) => !results[i]).map((f) => f.name)

const seen = new Map()
const duplicates = []
const invalidValue = []
for (const r of results) {
  if (!r) continue
  for (const c of r.clauses || []) {
    if (!VALUES.includes(c.value)) { invalidValue.push(c.clause); continue }
    if (seen.has(c.clause)) { duplicates.push(c.clause); continue }
    seen.set(c.clause, c)
  }
}

const expected = FAMILIES.flatMap((f) => f.clauses)
const expectedSet = new Set(expected)
const unverdicted = expected.filter((c) => !seen.has(c))
const unexpected = [...seen.keys()].filter((c) => !expectedSet.has(c))
const triage = expected.filter((c) => seen.has(c)).map((c) => seen.get(c))
const counts = VALUES.reduce((acc, v) => ({ ...acc, [v]: triage.filter((c) => c.value === v).length }), {})
// Several families see the same shared fault. Exact repeats are dropped here; near repeats are for the
// orchestrator, who also runs each one before calling it a defect (Step 4).
const reportedDefects = results.filter(Boolean).flatMap((r) => r.sharedCodeDefects || [])
const sharedCodeDefects = [...new Set(reportedDefects.map((d) => String(d).trim()))]

log(`${triage.length}/${expected.length} clauses triaged across ${results.filter(Boolean).length}/${FAMILIES.length} families. ${JSON.stringify(counts)}`)
if (lostFamilies.length) log(`FAMILY AGENT FAILED: ${lostFamilies.join(' | ')}. Their clauses are untriaged, not clean.`)
if (unverdicted.length) log(`${unverdicted.length} clause(s) got NO value: ${unverdicted.join(', ')}`)
if (unexpected.length) log(`${unexpected.length} value(s) name a clause not in the enumeration: ${unexpected.join(', ')}`)
if (duplicates.length) log(`${duplicates.length} clause(s) were triaged twice; the first was kept: ${duplicates.join(', ')}`)

// ---------- the finished report, built here so the turn after the workflow only saves and prints ----------
const L = []
const list = (xs, f) => { if (!xs.length) L.push('- none'); xs.forEach((x) => L.push(`- ${f(x)}`)) }
L.push(`## Expressiveness triage: ${AWARD}`, '')
if (cutByLimit.length || lostFamilies.length || unverdicted.length || unexpected.length || duplicates.length || invalidValue.length) {
  L.push('### Not triaged (read this first). Step 4 cannot be presented until these are empty.', '')
  if (cutByLimit.length) L.push(`**Cut by the limit** (maxFamilies ${MAX_FAMILIES}): ${cutFamilies.map((f) => f.name).join(' | ')}; clauses ${cutByLimit.join(', ')}`)
  if (lostFamilies.length) L.push(`**Lost families** (the agent failed): ${lostFamilies.join(' | ')}`)
  if (unverdicted.length) L.push(`**Unverdicted** (${unverdicted.length}): ${unverdicted.join(', ')}`)
  if (unexpected.length) L.push(`**Unexpected** ids not in the enumeration: ${unexpected.join(', ')}`)
  if (duplicates.length) L.push(`**Duplicates** (first kept): ${duplicates.join(', ')}`)
  if (invalidValue.length) L.push(`**Not one of the six values**: ${invalidValue.join(', ')}`)
  L.push('')
}
L.push(`Counts: ${VALUES.map((v) => `${counts[v]} ${v}`).join(' / ')}`, '')
const by = (v) => triage.filter((c) => c.value === v)
L.push(`### needs_capability (${counts.needs_capability})`, '')
list(by('needs_capability'), (c) => `cl ${c.clause}: ${c.detail} ("${c.quote}")`)
L.push('', `### refuse (${counts.refuse})`, '')
list(by('refuse'), (c) => `cl ${c.clause}: ${c.detail} ("${c.quote}")`)
L.push('', `### Suspected defects in shared code (${sharedCodeDefects.length} of ${reportedDefects.length} reports after exact repeats). ` +
  `As reported, not yet run: merge the ones that are one fault, run each on a shipped award, and keep only those that reproduce.`, '')
list(sharedCodeDefects, (d) => d)
L.push('', `### open_reading (${counts.open_reading})`, '')
list(by('open_reading'), (c) => `cl ${c.clause}: ${c.detail}. Setting: ${c.destination || 'NONE GIVEN'}`)
L.push('', '### Full triage table', '', '| clause | value | detail | quote |', '|---|---|---|---|')
triage.forEach((c) => L.push(`| ${c.clause} | ${c.value} | ${String(c.detail).replace(/\|/g, '/').replace(/\n/g, ' ')} | ${String(c.quote).replace(/\|/g, '/').replace(/\n/g, ' ')} |`))

return {
  award: AWARD,
  clausesExpected: expected.length,
  clausesTriaged: triage.length,
  counts,
  cutByLimit,
  unverdicted,
  unexpected,
  duplicates,
  invalidValue,
  lostFamilies,
  sharedCodeDefects,
  triage,
  report: L.join('\n'),
}
