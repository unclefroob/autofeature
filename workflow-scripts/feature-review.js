export const meta = {
  name: 'feature-review',
  description: 'Focused review of ONE proposed feature: product opinion plus engineering build advice, scoped to the feature under discussion (not the whole product)',
  whenToUse: 'Started by /autofeature:feature-review with args { repo, feature, notes }',
  phases: [
    { title: 'Scan', detail: 'find only the code relevant to this feature', model: 'sonnet' },
    { title: 'Advise', detail: 'product advisor + build advisor in parallel', model: 'sonnet' },
    { title: 'Synthesize', detail: 'one opinionated recommendation + build plan', model: 'sonnet' },
  ],
}

// Inputs. args arrives as an object; a JSON string is accepted too.
//   repo    (required) repo root the scan reads
//   feature (required) the distilled feature under discussion
//   notes   (optional) constraints or goals the user stated
// Returns the recommendation fields plus `report`, the finished text in the
// "Report output" format of adapted/feature-advice.md.
let A = args || {}
if (typeof A === 'string') {
  try { A = JSON.parse(A) } catch (e) { throw new Error('feature-review: args must be a JSON object with the fields listed above, not plain text.') }
}
const clean = v => {
  const s = v == null ? '' : String(v).trim()
  return (s.toLowerCase() === 'undefined' || s.toLowerCase() === 'null') ? '' : s
}
const REPO = clean(A.repo)
const FEATURE = clean(A.feature)
const NOTES = clean(A.notes)
if (!REPO) throw new Error('feature-review: args.repo is required (the repo root, usually the current directory).')
if (!FEATURE) throw new Error('feature-review: args.feature is required. Name the feature to review, then run it again.')

const notesLine = NOTES ? `Constraints/goals: ${NOTES}` : ''

// ---------- schemas ----------
const SCAN = {
  type: 'object', required: ['stack', 'touchpoints'],
  properties: {
    stack: { type: 'string' },
    touchpoints: { type: 'array', items: { type: 'object', required: ['path', 'role'],
      properties: { path: { type: 'string' }, role: { type: 'string' } } } },
    priorArt: { type: 'array', items: { type: 'string' } },
    notes: { type: 'string' },
  },
}
const ADVICE = {
  type: 'object', required: ['lens', 'opinion', 'recommendations'],
  properties: {
    lens: { type: 'string' },
    verdict: { type: 'string' },
    opinion: { type: 'string' },
    recommendations: { type: 'array', items: { type: 'string' } },
    risks: { type: 'array', items: { type: 'string' } },
    openQuestions: { type: 'array', items: { type: 'string' } },
  },
}
const RECO = {
  type: 'object', required: ['opinion', 'recommendedApproach', 'buildPlan'],
  properties: {
    opinion: { type: 'string' },
    recommendedApproach: { type: 'string' },
    scope: { type: 'object', properties: {
      mvp: { type: 'array', items: { type: 'string' } },
      fastFollow: { type: 'array', items: { type: 'string' } },
      cut: { type: 'array', items: { type: 'string' } },
    } },
    buildPlan: { type: 'array', items: { type: 'string' } },
    risks: { type: 'array', items: { type: 'string' } },
    openQuestions: { type: 'array', items: { type: 'string' } },
    readyToBuild: { type: 'boolean' },
    suggestedAutofeaturePrompt: { type: 'string' },
  },
}

// ---------- Phase 1: Scan (only what THIS feature touches) ----------
phase('Scan')
const scan = await agent(
  `Find ONLY the code relevant to building this ONE feature. Do NOT map the whole product or audit unrelated areas.

Feature: ${FEATURE}
${notesLine}
Repo: ${REPO}

Return:
- stack: the relevant stack (e.g. "Express + Mongoose API", "React (Vite)", "React Native").
- touchpoints: the 3–8 files/modules this feature would create, modify, or should follow as a pattern, each with a one-line role.
- priorArt: any existing code that already does something similar (so the build reuses it, not reinvents it).
- notes: anything load-bearing the advisors should know (auth pattern, data-fetching layer, conventions).

Be concise and specific. Open the real files for the touchpoints you list.`,
  { label: 'scan', phase: 'Scan', schema: SCAN, model: 'sonnet' }
)
if (!scan) throw new Error('feature-review: the Scan agent returned nothing, so there is no code context to advise on. Run it again.')
log(`Scanned: ${scan.stack || '?'}, ${scan.touchpoints?.length || 0} touchpoints, ${scan.priorArt?.length || 0} prior art`)

// ---------- Phase 2: Advise (two independent perspectives, in parallel) ----------
phase('Advise')
const scanJson = JSON.stringify(scan)
const [product, build] = await parallel([
  // Product advisor: the registered product-strategist agent, CEO and PM lenses together.
  () => agent(
    `Apply your CEO and PM lenses together to ONE proposed feature, and give an opinion rather than a findings list. Scope: THIS feature only. Do not audit the rest of the product.

Feature: ${FEATURE}
${notesLine}
Relevant code context (from a scan of ${REPO}): ${scanJson}

Answer: Is this worth building? Who is it for and what is the core job? What is the SHARPEST, smallest valuable version (the MVP)? What should be deferred or cut? What does THIS feature need to feel complete (the obvious adjacent piece a user expects)? Flag any product risk. Be opinionated and concrete. Set lens="product".`,
    { label: 'advise:product', phase: 'Advise', schema: ADVICE, model: 'sonnet', agentType: 'autofeature:product-strategist' }
  ),
  () => agent(
    `You are a BUILD advisor (senior engineer for this stack). Scope: THIS feature ONLY.

Feature: ${FEATURE}
${notesLine}
Repo: ${REPO}
Relevant code context: ${scanJson}

Advise HOW to build it in THIS codebase: the recommended approach/architecture, where it fits, the data-model / API / UI shape as relevant (sketch the contract), key technical decisions with trade-offs, the riskiest parts and edge cases, a test strategy, and a rough build sequence. REUSE the prior art and conventions from the scan, don't reinvent. Be specific to this repo's stack. Set lens="build".`,
    { label: 'advise:build', phase: 'Advise', schema: ADVICE, model: 'sonnet' }
  ),
])
const lost = []
if (!product) lost.push('product advisor')
if (!build) lost.push('build advisor')
if (lost.length === 2) throw new Error('feature-review: both advisors failed, so there is nothing to synthesize. Run it again.')
if (lost.length) log(`Lost 1 of 2 advisors (${lost[0]}). The recommendation is built from the other one only.`)

// ---------- Phase 3: Synthesize one opinionated recommendation ----------
phase('Synthesize')
const reco = await agent(
  `Synthesize ONE opinionated recommendation for building this feature, advice a builder will act on directly.

Feature: ${FEATURE}
${notesLine}
Product advice: ${product ? JSON.stringify(product) : '(missing: the product advisor failed, say so in openQuestions)'}
Build advice: ${build ? JSON.stringify(build) : '(missing: the build advisor failed, say so in openQuestions)'}

Produce:
- opinion: 2–4 sentences. Is it worth building, and what's the sharpest version? Take a clear stance.
- recommendedApproach: the approach you'd actually take, in this codebase.
- scope: { mvp: [build now], fastFollow: [soon after], cut: [explicitly not now] }.
- buildPlan: an ordered list of concrete build steps (backend → API → UI, or as fits the stack).
- risks: the few things most likely to bite (edge cases, data, perf, auth).
- openQuestions: decisions that need the user before building.
- readyToBuild: true if this could go straight to /autofeature, false if a decision is needed first.
- suggestedAutofeaturePrompt: a single ready-to-run feature request for "/autofeature [mode:] …" that captures the MVP scope.

Be decisive. If it's a bad idea or premature, say so and explain the better move.`,
  { label: 'synthesize', phase: 'Synthesize', schema: RECO, model: 'sonnet' }
)
if (!reco) throw new Error('feature-review: the Synthesize agent returned nothing. Run it again.')

// ---------- Report (built in code) ----------
const scope = reco.scope || {}
const list = (xs, none) => (xs && xs.length ? xs.join('; ') : none)
const bullets = (xs, none) => (xs && xs.length ? xs.map(x => `  - ${x}`).join('\n') : `  ${none}`)
const ready = reco.readyToBuild === true
const lines = [
  `=== Feature Review: ${FEATURE} ===`,
  `Stack: ${scan.stack || 'unknown'}`,
]
if (!ready) lines.push('', 'Not ready to build yet. Answer the open questions below first.')
if (lost.length) lines.push('', `Note: the ${lost[0]} failed, so this advice comes from one advisor only.`)
lines.push(
  '',
  'Opinion',
  `  ${reco.opinion}`,
  '',
  'Recommended approach',
  `  ${reco.recommendedApproach}`,
  '',
  'Scope',
  `  Build now (MVP):  ${list(scope.mvp, 'none named')}`,
  `  Fast-follow:      ${list(scope.fastFollow, 'none')}`,
  `  Cut / defer:      ${list(scope.cut, 'none')}`,
  '',
  'Build plan',
  (reco.buildPlan || []).map((s, i) => `  ${i + 1}. ${s}`).join('\n') || '  none given',
  '',
  'Risks & edge cases',
  bullets(reco.risks, 'none flagged'),
  '',
  'Open questions',
  bullets(reco.openQuestions, 'none'),
)
if (reco.suggestedAutofeaturePrompt) {
  lines.push('', `${ready ? 'Ready to build?' : 'Once the questions are answered:'} → /autofeature ${reco.suggestedAutofeaturePrompt}`)
}
const report = lines.join('\n')

return {
  feature: FEATURE,
  stack: scan.stack || '',
  ...reco,
  readyToBuild: ready,
  lost,
  report,
}
