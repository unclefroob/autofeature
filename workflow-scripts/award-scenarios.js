export const meta = {
  name: 'award-scenarios',
  description: 'Behavioural check: price real situations, derive the expected pay from the award blind and twice, adjudicate disagreements adversarially',
  phases: [
    { title: 'Derive',     detail: 'two blind readers per scenario, from clause text and the input, never the engine answer' },
    { title: 'Adjudicate', detail: 'a skeptic sees both readings, the engine answer and the customer choices, and rules on every scenario' },
  ],
}

// Method: awards/scenario-workflow.md. Started by skills/award-scenarios/SKILL.md with
// args = { award, scenarios, choices?, service?, mode?, batches?, batchAbove?, skepticMax?, maxScenarios? },
// scenarios being the array `npm run scenarios` wrote. af-award-run-file writes a copy of this script
// with the args inside it (`run.js`), which is how it is normally started.
let A = args || {}
if (typeof A === 'string') {
  try { A = JSON.parse(A) } catch (e) { throw new Error('award-scenarios: args must be a JSON object with the fields listed above, not plain text.') }
}
const AWARD = A.award
const ALL = A.scenarios || []
// The questions this award leaves to each customer, as { clause, question, suggested, options }. Only
// the adjudicator sees them. Without them it called two recorded choices engine defects (MA000009,
// 24 December 2026): a scenario priced on the starting answer reads as wrong to anybody shown only
// the clause.
const CHOICES = A.choices || []
const SVC = A.service || null

// 'each': two readers and an adjudicator per scenario, 3N agents. 'batched': the scenarios split
// across `batches` files, two blind readers per file, then ONE adjudicator for them all. MA000009's 22
// scenarios were 66 agents one way and 7 the other, with the same findings. 'auto' batches above
// `batchAbove` scenarios.
const MODE = A.mode || 'auto'
const BATCH_ABOVE = A.batchAbove || 10
const BATCHES = Math.max(1, A.batches || 3)
const SKEPTIC_MAX = A.skepticMax || 25

// A safety limit, not a sample: an award has tens of scenarios. Anything cut is logged, returned,
// and listed first in the report.
const MAX_SCENARIOS = A.maxScenarios || 300
const SCENARIOS = ALL.slice(0, MAX_SCENARIOS)
const cutByLimit = ALL.slice(MAX_SCENARIOS).map((s) => s.id)
if (cutByLimit.length) log(`CUT BY THE LIMIT: ${cutByLimit.length} of ${ALL.length} scenarios were not run (maxScenarios ${MAX_SCENARIOS}).`)

// A priced record must show every line that makes up its total: minimum payments, the meal break
// payment, waiting time, all-purpose allowances, higher duties. A reader shown segments that do not
// add up to the total judges a sum it cannot see, and on MA000009's first run every such scenario came
// back as a dispute. The readers still run; the record is listed first so `npm run scenarios` is fixed.
const COMPONENT_KEYS = ['minimumPayments', 'mealBreakPayment', 'waitingToBePaid', 'allPurposeAllowances', 'higherDuties']
function recordGap(s) {
  const e = s.engine || {}
  if (e.outcome !== 'priced' || e.total == null || !Array.isArray(e.segments)) return null
  const seg = e.segments.reduce((n, x) => n + Number(x.amount || 0), 0)
  const total = Number(e.total)
  if (Math.abs(seg - total) < 0.01) return null
  const missing = COMPONENT_KEYS.filter((k) => !(k in e))
  if (!missing.length) return null
  return `${s.id}: the segments add to ${seg.toFixed(2)} and the total is ${total.toFixed(2)}, and the record has no ${missing.join(', ')}`
}
const incompleteRecords = SCENARIOS.map(recordGap).filter(Boolean)
if (incompleteRecords.length) log(`${incompleteRecords.length} priced record(s) do not show every line of their total. Fix npm run scenarios.`)

// "20.7(b), 20.7(c)" names clause 20.7. A choice belongs to a scenario when it names a clause the
// scenario cites.
const leafClauses = (cited) => String(cited || '').replace(/\([^)]*\)/g, ' ').match(/\b(?:\d+[A-Z]?|[A-Z])(?:\.\d+)*\b/g) || []
function choicesFor(s) {
  const mine = new Set((s.clauses || []).flatMap((c) => leafClauses(c.clause)))
  return CHOICES.filter((c) => leafClauses(c.clause).some((x) => mine.has(x) || [...mine].some((m) => m.startsWith(x + '.') || x.startsWith(m + '.'))))
}
const choicesBlock = (s) => {
  const mine = choicesFor(s)
  return mine.length
    ? `CUSTOMER CHOICES ON THESE CLAUSES, each answered by the customer in the app; the engine prices the ` +
      `starting answer unless the input says otherwise:\n${JSON.stringify(mine, null, 2)}\n` +
      `A difference that is exactly one of these questions, priced on its starting answer, is customer_choice, ` +
      `not engine_defect. If the clause's own words rule the starting answer out, it is engine_defect.\n\n`
    : ''
}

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
      enum: ['engine_defect', 'customer_choice', 'seed_wrong', 'ambiguous', 'engine_correct'],
      description:
        'engine_defect: the engine is wrong and the award says so. customer_choice: the difference is a ' +
        'question the customer answers, priced on its starting answer. seed_wrong: the scenario is ' +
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

WHAT THE ENGINE ACTUALLY DID (every line of the total is listed; read them all before saying one is missing)
${JSON.stringify(s.engine, null, 2)}

${choicesBlock(s)}READER A DERIVED
${JSON.stringify(readerA, null, 2)}

READER B DERIVED
${JSON.stringify(readerB, null, 2)}

Rule on it:
- engine_defect if the engine's answer contradicts the clause text — say exactly which segment or finding,
  what the award requires instead, and which way the money moves.
- Pay special attention to anything in a reader's mustAlsoApply that the engine's output does not contain:
  a penalty that never fired is a silent underpayment and is the hardest defect to see.
- customer_choice if the difference is exactly one of the customer choices listed, priced on its starting
  answer.
- seed_wrong if the readers priced a different situation than the one the engine was actually handed —
  the scenario's facts and its prose disagree, or it asks for something the input does not encode.
- ambiguous if the award leaves this genuinely open, or the clause text provided was not enough to decide.
  This is a real answer, not a cop-out.
- engine_correct only if you can show the readers made the error and the engine follows the clause.${SVC
  ? `\n\nThe service is at ${SVC}. A claim about what the engine does must quote the file and line you read.` : ''}`

// Two readers, then always an adjudicator. Skipping adjudication where the readers "agreed" with the
// engine does not work: the readers derive free-text segments, and a shape match (both say "priced",
// the engine says "priced") hides a wrong rate on a segment underneath. The adjudicator returns
// engine_correct where the readers erred, so nothing is lost but the shortcut.
const runEach = () => pipeline(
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

// ---------- Batched mode ----------
const scenarioText = (s, n) => `[${n}] ${s.id}: ${s.title || ''}\nSITUATION\n${s.situation}\nWHAT THIS IS PROBING\n${s.probes}\n` +
  `THE EXACT FACTS\n${JSON.stringify(s.input)}\nTHE GOVERNING CLAUSES, verbatim:` +
  s.clauses.map((c) => `\n[${c.clause}] ${c.heading || ''}\n${c.text}`).join('\n')

const BATCH_DERIVE_SCHEMA = {
  type: 'object', required: ['answers'],
  properties: {
    answers: {
      type: 'array',
      items: { ...DERIVE_SCHEMA, required: ['id', ...DERIVE_SCHEMA.required], properties: { id: { type: 'string' }, ...DERIVE_SCHEMA.properties } },
    },
  },
}

const batchReaderPrompt = (part, letter) => `You are reader ${letter}, pricing ${part.length} employment situations
under ${AWARD} from the award's own words. You have NOT been told what any engine produced, and you must not
guess at it. Treat each situation on its own. For each, return its id and what the engine SHOULD do, in the
fields asked for: the blocks of hours and the percentage each is paid (an hour that crosses 6pm, midnight or
an overtime threshold is two blocks), the findings of a roster check, or "refused" with the clause. Name in
mustAlsoApply anything a situation attracts that an engine might leave out: minimum payments, a meal break
payment, waiting time, allowances, higher duties. Reason ONLY from the clause text given; anything you need
and were not given goes in missingClauseText. Answer every id.

${part.map((s, i) => scenarioText(s, i + 1)).join('\n\n')}`

async function runBatched() {
  const parts = [...Array(BATCHES)].map((_, b) => SCENARIOS.filter((_, i) => i % BATCHES === b)).filter((p) => p.length)
  const reads = await parallel(parts.flatMap((part, b) => ['A', 'B'].map((l) => () =>
    agent(batchReaderPrompt(part, l), { label: `derive:batch${b + 1}:${l}`, phase: 'Derive', schema: BATCH_DERIVE_SCHEMA, model: 'sonnet' })
      .then((r) => ({ l, answers: r ? r.answers || [] : null })))))
  const by = { A: new Map(), B: new Map() }
  reads.forEach((r) => { if (r && r.answers) r.answers.forEach((x) => by[r.l].set(x.id, x)) })
  const chunks = []
  for (let i = 0; i < SCENARIOS.length; i += SKEPTIC_MAX) chunks.push(SCENARIOS.slice(i, i + SKEPTIC_MAX))
  const rulings = await parallel(chunks.map((chunk, ci) => () => agent(
    `You are adjudicating ${chunk.length} ${AWARD} scenarios. For each you have the situation, the award's words, ` +
    `what the engine did, any customer choices on its clauses, and two blind readings. Rule on EVERY one. Prefer ` +
    `to find the ENGINE wrong; default to "ambiguous" over a forced verdict.\n` +
    `- engine_defect: the engine contradicts the clause. Name the segment or line, what the award requires, and ` +
    `which way the money moves. Anything in a reader's mustAlsoApply that is not among the engine's lines is a ` +
    `silent underpayment unless a line covers it.\n- customer_choice: the difference is exactly a listed choice, ` +
    `priced on its starting answer.\n- seed_wrong: the facts and the prose of the scenario disagree.\n` +
    `- ambiguous: the award leaves it open, or the clauses given were not enough.\n- engine_correct: the readers ` +
    `erred and the engine follows the clause.\n` +
    (SVC ? `The service is at ${SVC}: a claim about what the engine does must quote the file and line you read.\n` : '') +
    `\n` + chunk.map((s, i) => `${scenarioText(s, i + 1)}\nWHAT THE ENGINE ACTUALLY DID (every line of the total):\n` +
      `${JSON.stringify(s.engine)}\n${choicesBlock(s)}READER A: ${JSON.stringify(by.A.get(s.id) || null)}\n` +
      `READER B: ${JSON.stringify(by.B.get(s.id) || null)}`).join('\n\n'),
    { label: `adjudicate:batch${ci + 1}`, phase: 'Adjudicate', model: 'opus',
      schema: { type: 'object', required: ['rulings'], properties: { rulings: { type: 'array',
        items: { ...ADJUDICATE_SCHEMA, required: ['id', ...ADJUDICATE_SCHEMA.required], properties: { id: { type: 'string' }, ...ADJUDICATE_SCHEMA.properties } } } } } })))
  const ruled = new Map()
  rulings.forEach((r) => { if (r) (r.rulings || []).forEach((x) => { if (!ruled.has(x.id)) ruled.set(x.id, x) }) })
  // A scenario nobody ruled on comes back null, so it is listed as lost, never as confirmed.
  return SCENARIOS.map((s) => {
    const x = ruled.get(s.id)
    if (!x) return null
    if (!by.A.get(s.id) && !by.B.get(s.id)) return { id: s.id, title: s.title, verdict: 'ambiguous', severity: 'none',
      explanation: 'Both readers left this scenario out; re-run it before trusting it.' }
    return { title: s.title, ...x, id: s.id }
  })
}

const BATCHED = MODE === 'batched' || (MODE === 'auto' && SCENARIOS.length > BATCH_ABOVE)
log(`${SCENARIOS.length} scenarios: ${BATCHED ? `batched, ${Math.min(BATCHES, SCENARIOS.length)} file(s), two readers each, then one adjudicator` : 'two readers and an adjudicator each'}.`)
const results = BATCHED ? await runBatched() : await runEach()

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
  mode: BATCHED ? 'batched' : 'each',
  incompleteRecords,
  defects: clean.filter((r) => r.verdict === 'engine_defect'),
  customerChoice: clean.filter((r) => r.verdict === 'customer_choice'),
  ambiguous: clean.filter((r) => r.verdict === 'ambiguous'),
  seedWrong: clean.filter((r) => r.verdict === 'seed_wrong'),
  confirmed: clean.filter((r) => r.verdict === 'engine_correct'),
}

// ---------- the finished report, built here so the turn after the workflow only saves and prints ----------
const L = []
const list = (xs, f) => { if (!xs.length) L.push('- none'); xs.forEach((x) => L.push(`- ${f(x)}`)) }
L.push(`## Behavioural verification: ${AWARD}`, '')
if (cutByLimit.length || lost.length || incompleteRecords.length) {
  L.push('### Not run, or not shown in full (read this first)', '')
  if (incompleteRecords.length) { L.push(`**Records missing lines of their total** (${incompleteRecords.length}). Fix npm run scenarios and run again:`); incompleteRecords.forEach((x) => L.push(`- ${x}`)) }
  if (cutByLimit.length) L.push(`**Cut by the limit** (maxScenarios ${MAX_SCENARIOS}): ${cutByLimit.join(', ')}`)
  if (lost.length) L.push(`**Lost** (no ruling at all): ${lost.join(', ')}`)
  L.push('')
}
const order = { underpays: 0, overpays: 1, wrong_but_neutral: 2, none: 3 }
const defects = [...out.defects].sort((x, y) => (order[x.severity] ?? 9) - (order[y.severity] ?? 9))
L.push(`### Engine defects (${defects.length})`, '')
list(defects, (d) => `**${d.id}** [${d.severity}] ${[d.locus, d.expectedVsActual, d.explanation].filter(Boolean).join('. ')}`)
L.push('', `### Customer choices, priced on the starting answer (${out.customerChoice.length})`, '')
list(out.customerChoice, (d) => `**${d.id}**: ${d.explanation}`)
L.push('', `### Ambiguous (${out.ambiguous.length})`, '')
list(out.ambiguous, (d) => `**${d.id}**: ${d.explanation}`)
L.push('', `### Seed wrong (${out.seedWrong.length}). Fix test/scenarios/${AWARD}.ts, not the engine.`, '')
list(out.seedWrong, (d) => `**${d.id}**: ${d.explanation}`)
L.push('', `### Confirmed (${out.confirmed.length}). Evidence, not proof.`, '')
list(out.confirmed, (d) => `${d.id}: ${d.title || ''}`)
L.push('', '### Coverage of this run', '',
  `${clean.length} of ${ALL.length} scenarios got a ruling (${out.mode} mode). These are the situations somebody thought to write; ` +
  `an interaction nobody wrote a scenario for is not checked here.`)
out.report = L.join('\n')

return out
