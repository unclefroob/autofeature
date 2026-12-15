export const meta = {
  name: 'award-scenarios',
  description: 'Behavioural check: price real situations, derive the expected pay from the award blind and twice, adjudicate disagreements adversarially',
  phases: [
    { title: 'Derive',     detail: 'two blind readers per scenario, from clause text and the input, never the engine answer' },
    { title: 'Adjudicate', detail: 'a skeptic sees both readings and the engine answer, and rules on every scenario' },
  ],
}

// Method: awards/scenario-workflow.md. Started by .claude/commands/award-scenarios.md with
// args = { award, scenarios, maxScenarios? }, scenarios being the array `npm run scenarios` wrote.
let A = args || {}
if (typeof A === 'string') {
  try { A = JSON.parse(A) } catch (e) { throw new Error('award-scenarios: args must be a JSON object with the fields listed above, not plain text.') }
}
const AWARD = A.award
const ALL = A.scenarios || []

// A safety limit, not a sample: an award has tens of scenarios. Anything cut is logged, returned,
// and listed first in the report.
const MAX_SCENARIOS = A.maxScenarios || 300
const SCENARIOS = ALL.slice(0, MAX_SCENARIOS)
const cutByLimit = ALL.slice(MAX_SCENARIOS).map((s) => s.id)
if (cutByLimit.length) log(`CUT BY THE LIMIT: ${cutByLimit.length} of ${ALL.length} scenarios were not run (maxScenarios ${MAX_SCENARIOS}).`)

const DERIVE_SCHEMA = {
  type: 'object',
  required: ['expectedOutcome', 'expected', 'mustAlsoApply', 'confidence', 'reasoning'],
  properties: {
    expectedOutcome: {
      type: 'string', enum: ['priced', 'checked', 'refused'],
      description: 'What the engine SHOULD do with this situation, before you have seen what it did.',
    },
    expected: {
      type: 'array',
      description:
        'For a priced shift, one entry per block of hours you would pay differently: the hours, the ' +
        'percentage of the base rate, and the clause that sets it. For a roster check, one entry per ' +
        'finding you would expect, with kind and clause. For a refusal, a single entry naming the reason.',
      items: {
        type: 'object',
        required: ['what', 'clause', 'arithmetic'],
        properties: {
          what: { type: 'string', description: 'e.g. "4 hours at 150%", or "min_engagement breach", or "refuse: not shiftwork"' },
          ratePercent: { type: 'string', description: 'e.g. "150" — omit for a roster finding or a refusal' },
          hours: { type: 'string' },
          clause: { type: 'string' },
          arithmetic: {
            type: 'string',
            description: 'How you got there, in words. A conclusion with no working is not an answer.',
          },
        },
      },
    },
    mustAlsoApply: {
      type: 'array', items: { type: 'string' },
      description:
        'Penalties, loadings or findings this situation attracts that you are NOT sure the engine will ' +
        'have produced — the things a wrong answer omits rather than gets wrong. Empty if none.',
    },
    missingClauseText: {
      type: 'array', items: { type: 'string' },
      description:
        'Clauses or figures you needed to answer and were NOT given the text for. Name them rather than ' +
        'supplying a rate from memory. Empty if the provided clauses were enough.',
    },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    reasoning: { type: 'string' },
  },
}

// Discipline 1: the blind readers never see `engine`. A reader shown the number it is meant to check
// will confirm it. Discipline 2: reason only from the clause text given, never from memory of what an
// award pays. Discipline 3: name what SHOULD apply, because a penalty that never fired is the failure
// that hides.
const derivePrompt = (s, letter) => `You are reader ${letter}, pricing one employment situation under
${AWARD} from the award's own words. You have NOT been told what any engine produced, and you must not
guess at it — derive the answer yourself.

SITUATION
${s.situation}

WHAT THIS IS PROBING
${s.probes}

THE EXACT FACTS
${JSON.stringify(s.input, null, 2)}

THE GOVERNING CLAUSES, verbatim from ${AWARD}:
${s.clauses.map((c) => `\n[${c.clause}] ${c.heading}\n${c.text}`).join('\n')}

Derive what the engine SHOULD do:
- If this is a shift to price, give the blocks of hours and the percentage each should be paid, with the
  clause and your arithmetic. Watch the boundaries — an hour that crosses 6pm, midnight, or the overtime
  threshold is two blocks, not one. Where penalties describe the same hours, say which one wins and why
  they do not stack.
- If this is a roster to check, give the findings you would expect, by kind and clause.
- If the situation is one the award says cannot be priced as asked, say "refused" and name the clause.

Reason ONLY from the clause text above. If you need a rate or a rule the text does not give you, put it
in missingClauseText and do not invent it. In mustAlsoApply, name anything this situation attracts that
an engine might silently leave out — the omission is the failure that hides.`

const ADJUDICATE_SCHEMA = {
  type: 'object',
  required: ['verdict', 'severity', 'explanation'],
  properties: {
    verdict: {
      type: 'string',
      enum: ['engine_defect', 'seed_wrong', 'ambiguous', 'engine_correct'],
      description:
        'engine_defect: the engine is wrong and the award says so. seed_wrong: the scenario is ' +
        'mis-specified and the engine is right about what it was actually asked. ambiguous: the award ' +
        'genuinely leaves this open, or the clause text given was not enough to decide. engine_correct: ' +
        'the readers erred and the engine is right.',
    },
    locus: {
      type: 'string',
      description: 'The specific segment, finding or figure in dispute. Omit for engine_correct.',
    },
    expectedVsActual: {
      type: 'string',
      description: 'What the award requires here versus what the engine did. Omit for engine_correct.',
    },
    severity: {
      type: 'string', enum: ['underpays', 'overpays', 'wrong_but_neutral', 'none'],
      description: 'Which direction the defect moves money. Underpayment is the one that reaches a payslip unnoticed.',
    },
    explanation: { type: 'string' },
  },
}

const adjudicatePrompt = (s, readerA, readerB) => `You are adjudicating one ${AWARD} scenario where an
independent reading disagrees with what the engine produced. Prefer to find the ENGINE wrong: your job
is to catch a defect, not to defend the code. But default to "ambiguous" over a forced verdict — a guess
dressed as a ruling is the failure this step exists to avoid.

SITUATION
${s.situation}

WHAT THIS IS PROBING
${s.probes}

THE GOVERNING CLAUSES, verbatim:
${s.clauses.map((c) => `\n[${c.clause}] ${c.heading}\n${c.text}`).join('\n')}

WHAT THE ENGINE ACTUALLY DID
${JSON.stringify(s.engine, null, 2)}

READER A DERIVED
${JSON.stringify(readerA, null, 2)}

READER B DERIVED
${JSON.stringify(readerB, null, 2)}

Rule on it:
- engine_defect if the engine's answer contradicts the clause text — say exactly which segment or finding,
  what the award requires instead, and which way the money moves.
- Pay special attention to anything in a reader's mustAlsoApply that the engine's output does not contain:
  a penalty that never fired is a silent underpayment and is the hardest defect to see.
- seed_wrong if the readers priced a different situation than the one the engine was actually handed —
  the scenario's facts and its prose disagree, or it asks for something the input does not encode.
- ambiguous if the award leaves this genuinely open, or the clause text provided was not enough to decide.
  This is a real answer, not a cop-out.
- engine_correct only if you can show the readers made the error and the engine follows the clause.`

// Two readers, then always an adjudicator. Skipping adjudication where the readers "agreed" with the
// engine does not work: the readers derive free-text segments, and a shape match (both say "priced",
// the engine says "priced") hides a wrong rate on a segment underneath. The adjudicator returns
// engine_correct where the readers erred, so nothing is lost but the shortcut.
const results = await pipeline(
  SCENARIOS,

  // Stage 1: two blind readers. Neither is handed `engine`.
  (s) =>
    parallel([
      () => agent(derivePrompt(s, 'A'), { label: `derive:${s.id}:A`, phase: 'Derive', schema: DERIVE_SCHEMA, model: 'sonnet' }),
      () => agent(derivePrompt(s, 'B'), { label: `derive:${s.id}:B`, phase: 'Derive', schema: DERIVE_SCHEMA, model: 'sonnet' }),
    ]).then((readings) => ({ s, readerA: readings[0], readerB: readings[1] })),

  // Stage 2: adjudicate. Sees both readings AND the engine output, the first point where they meet.
  async ({ s, readerA, readerB }) => {
    if (!readerA && !readerB) {
      return { id: s.id, title: s.title, verdict: 'ambiguous', severity: 'none',
               explanation: 'Both readers failed to return; re-run this scenario before trusting it.' }
    }
    const ruling = await agent(adjudicatePrompt(s, readerA, readerB), {
      label: `adjudicate:${s.id}`, phase: 'Adjudicate', schema: ADJUDICATE_SCHEMA, model: 'sonnet',
    })
    return { id: s.id, title: s.title, ...(ruling || { verdict: 'ambiguous', severity: 'none',
             explanation: 'The adjudicator did not return; re-run this scenario before trusting it.' }) }
  },
)

// A scenario whose pipeline threw comes back null: named, never dropped.
const lost = SCENARIOS.filter((_, i) => !results[i]).map((s) => s.id)
if (lost.length) log(`${lost.length} scenario(s) failed inside the workflow and got no ruling: ${lost.join(', ')}`)

const clean = results.filter(Boolean)
const out = {
  award: AWARD,
  scenarios: clean.length,
  scenariosGiven: ALL.length,
  cutByLimit,
  lost,
  defects: clean.filter((r) => r.verdict === 'engine_defect'),
  ambiguous: clean.filter((r) => r.verdict === 'ambiguous'),
  seedWrong: clean.filter((r) => r.verdict === 'seed_wrong'),
  confirmed: clean.filter((r) => r.verdict === 'engine_correct'),
}

// ---------- the finished report, built here so the turn after the workflow only saves and prints ----------
const L = []
const list = (xs, f) => { if (!xs.length) L.push('- none'); xs.forEach((x) => L.push(`- ${f(x)}`)) }
L.push(`## Behavioural verification: ${AWARD}`, '')
if (cutByLimit.length || lost.length) {
  L.push('### Not run (read this first)', '')
  if (cutByLimit.length) L.push(`**Cut by the limit** (maxScenarios ${MAX_SCENARIOS}): ${cutByLimit.join(', ')}`)
  if (lost.length) L.push(`**Lost** (no ruling at all): ${lost.join(', ')}`)
  L.push('')
}
const order = { underpays: 0, overpays: 1, wrong_but_neutral: 2, none: 3 }
const defects = [...out.defects].sort((x, y) => (order[x.severity] ?? 9) - (order[y.severity] ?? 9))
L.push(`### Engine defects (${defects.length})`, '')
list(defects, (d) => `**${d.id}** [${d.severity}] ${[d.locus, d.expectedVsActual, d.explanation].filter(Boolean).join('. ')}`)
L.push('', `### Ambiguous (${out.ambiguous.length})`, '')
list(out.ambiguous, (d) => `**${d.id}**: ${d.explanation}`)
L.push('', `### Seed wrong (${out.seedWrong.length}). Fix test/scenarios/${AWARD}.ts, not the engine.`, '')
list(out.seedWrong, (d) => `**${d.id}**: ${d.explanation}`)
L.push('', `### Confirmed (${out.confirmed.length}). Evidence, not proof.`, '')
list(out.confirmed, (d) => `${d.id}: ${d.title || ''}`)
L.push('', '### Coverage of this run', '',
  `${clean.length} of ${ALL.length} scenarios got a ruling. These are the situations somebody thought to write; ` +
  `an interaction nobody wrote a scenario for is not checked here.`)
out.report = L.join('\n')

return out
