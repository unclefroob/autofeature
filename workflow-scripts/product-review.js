export const meta = {
  name: 'product-review',
  description: 'CEO / PM / flow-walker product review: map the product surface, find gaps and broken flows, verify against code, synthesize a prioritized report',
  whenToUse: 'Started by /autofeature:product-review and /autofeature Step 4.5 with args { repo, mode, featureBrief, notes, siteUrl }',
  phases: [
    { title: 'Map', detail: 'map product surface, user journeys, entities', model: 'sonnet' },
    { title: 'Review', detail: 'CEO + PM + flow-walker lenses in parallel', model: 'sonnet' },
    { title: 'Verify', detail: 'adversarially verify high-severity gap/flow claims against the code', model: 'sonnet' },
    { title: 'Synthesize', detail: 'dedupe, prioritize, recommend next features', model: 'sonnet' },
  ],
}

// Inputs. args arrives as an object; a JSON string is accepted too.
//   repo         (required) repo root, the source of truth
//   mode         (optional) 'product' (whole-product audit, default) | 'feature' (pre-build)
//   featureBrief (optional) path to the Feature Brief; '' when there is none
//   notes        (optional) the user's own description of the feature, or extra context
//   siteUrl      (optional) live deployment URL
//   title        (optional) name for the report header
// In feature mode, featureBrief or notes must say what the feature is.
// Returns the synthesis plus `report`, the finished text in the "Report output" format of
// adapted/feature-product-review.md, and `dropped` (claims the Verify cap left unchecked).
let A = args || {}
if (typeof A === 'string') {
  try { A = JSON.parse(A) } catch (e) { throw new Error('product-review: args must be a JSON object with the fields listed above, not plain text.') }
}
const clean = v => {
  const s = v == null ? '' : String(v).trim()
  return (s.toLowerCase() === 'undefined' || s.toLowerCase() === 'null') ? '' : s
}
const REPO = clean(A.repo)
const MODE = clean(A.mode) || 'product'
const BRIEF = clean(A.featureBrief)
const NOTES = clean(A.notes)
const SITE_URL = clean(A.siteUrl)
if (!REPO) throw new Error('product-review: args.repo is required (the repo root, usually the current directory).')
if (MODE !== 'product' && MODE !== 'feature') throw new Error(`product-review: args.mode must be "product" or "feature", got "${MODE}".`)
if (MODE === 'feature' && !BRIEF && !NOTES) throw new Error('product-review: feature mode needs args.featureBrief (a brief path) or args.notes (the feature in the user\'s words).')

const VERIFY_CAP = 8   // most high-severity gap/flow claims checked against the code

const norm = s => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const keyOf = f => norm(f.title) + '|' + norm(f.where)
const SEV = { critical: 0, high: 1, medium: 2, low: 3 }
const sevRank = s => (s in SEV ? SEV[s] : 4)

// ---------- schemas ----------
const PRODUCT_MAP = {
  type: 'object', required: ['surfaces', 'journeys', 'entities'],
  properties: {
    summary: { type: 'string' },
    surfaces: { type: 'array', items: { type: 'object', required: ['kind', 'name', 'role'],
      properties: { kind: { type: 'string' }, name: { type: 'string' }, role: { type: 'string' }, location: { type: 'string' } } } },
    journeys: { type: 'array', items: { type: 'object', required: ['name', 'steps'],
      properties: { name: { type: 'string' }, steps: { type: 'array', items: { type: 'string' } } } } },
    entities: { type: 'array', items: { type: 'string' } },
    proposedFeature: { type: 'string' },
  },
}
const FINDINGS = {
  type: 'object', required: ['findings'],
  properties: { findings: { type: 'array', items: {
    type: 'object', required: ['lens', 'type', 'title', 'severity', 'where', 'evidence', 'recommendation'],
    properties: {
      lens: { type: 'string', enum: ['ceo', 'pm', 'flow'] },
      type: { type: 'string', enum: ['gap', 'broken-flow', 'risk', 'opportunity'] },
      title: { type: 'string' }, severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
      where: { type: 'string' }, evidence: { type: 'string' }, recommendation: { type: 'string' },
      confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    } } } },
}
const VERDICT = {
  type: 'object', required: ['refuted', 'reason'],
  properties: { refuted: { type: 'boolean' }, reason: { type: 'string' }, evidence: { type: 'string' } },
}
const SYNTHESIS = {
  type: 'object', required: ['summary', 'findings', 'recommendedNextFeatures'],
  properties: {
    summary: { type: 'string' },
    counts: { type: 'object', properties: { critical: { type: 'number' }, high: { type: 'number' }, medium: { type: 'number' }, low: { type: 'number' } } },
    findings: { type: 'array', items: { type: 'object', required: ['title', 'type', 'severity', 'where', 'recommendation'],
      properties: { title: { type: 'string' }, type: { type: 'string' }, severity: { type: 'string' }, where: { type: 'string' },
        lens: { type: 'string' }, recommendation: { type: 'string' }, verified: { type: 'string' } } } },
    recommendedNextFeatures: { type: 'array', items: { type: 'object', required: ['title', 'why'],
      properties: { title: { type: 'string' }, why: { type: 'string' }, severity: { type: 'string' } } } },
  },
}

// ---------- Phase 1: Map ----------
phase('Map')
const featureSource = [
  BRIEF ? `Read the Feature Brief at ${BRIEF}.` : '',
  NOTES ? `The user describes the feature like this: ${NOTES}` : '',
].filter(Boolean).join(' ')
const featureLine = MODE === 'feature'
  ? `A feature is PROPOSED but NOT yet built. ${featureSource} Capture what it proposes as "proposedFeature", and map the EXISTING product around it so the lenses can judge fit and gaps.`
  : `Map the WHOLE product as it exists today.${NOTES ? ` Context from the user: ${NOTES}` : ''}`
const siteLine = SITE_URL
  ? `A live deployment exists at ${SITE_URL}. You may note what a user/crawler sees there, but the codebase is the source of truth.`
  : ''
const map = await agent(
  `You are mapping a software product's surface for a product review. Repo: ${REPO}.
${featureLine}
${siteLine}

Produce a Product Map:
- surfaces: every user-facing entry point: routes/endpoints, screens/pages, major features. For each: kind (route|screen|feature|endpoint), name, one-line role, location (file/path).
- journeys: the 3–7 PRIMARY user journeys (e.g. "sign up → onboard → first value", "create X → see it → edit → delete"), each an ordered list of concrete steps.
- entities: the core data entities (collections/models/tables).
${MODE === 'feature' ? '- proposedFeature: one paragraph on what the brief proposes.' : ''}

Ground everything in real files. Do not invent surfaces that don't exist in the repo. Be concise.`,
  { label: 'map', phase: 'Map', schema: PRODUCT_MAP, model: 'sonnet' }
)
if (!map) throw new Error('product-review: the Map agent returned nothing, so the lenses have no product map. Run it again.')
log(`Mapped ${map.surfaces?.length || 0} surfaces, ${map.journeys?.length || 0} journeys`)

// ---------- Phase 2: Review (3 lenses of the registered product-strategist; barrier to dedupe) ----------
phase('Review')
const mapJson = JSON.stringify(map)
const focus = MODE === 'feature'
  ? `Evaluate the PROPOSED feature ("${map.proposedFeature || NOTES || 'see brief'}") IN THE CONTEXT of this product: does it make sense, what gaps does it leave, does it complete the journey it touches, and what adjacent gaps does it expose?${BRIEF ? ` Feature Brief: ${BRIEF}.` : ''}`
  : 'Audit the WHOLE product as it exists.'

const LENSES = [
  { key: 'ceo', types: 'type ∈ {gap, risk, opportunity}.' },
  { key: 'pm', types: 'type ∈ {gap, risk, opportunity}.' },
  { key: 'flow', types: 'type is usually broken-flow. Name the specific broken step and the file/route where the chain breaks.' },
]
const reviewResults = await parallel(LENSES.map(l => () =>
  agent(
    `Wear ONLY your ${l.key} lens for this pass. Set lens="${l.key}" on every finding. ${l.types}

${focus}

Repo: ${REPO}${SITE_URL ? `. Live site: ${SITE_URL}` : ''}

Product Map (JSON):
${mapJson}`,
    { label: `review:${l.key}`, phase: 'Review', schema: FINDINGS, model: 'sonnet', agentType: 'autofeature:product-strategist' }
  )
))
const lostLenses = LENSES.filter((l, i) => !reviewResults[i]).map(l => l.key)
if (lostLenses.length) log(`Lost ${lostLenses.length} of 3 lenses (${lostLenses.join(', ')}). Their view is missing from this report.`)
const reviews = reviewResults.filter(Boolean)
if (!reviews.length) throw new Error('product-review: all three lenses failed. Run it again (resume keeps the map).')

const raw = reviews.flatMap(r => r.findings || [])
log(`${raw.length} raw findings across ${reviews.length} lenses`)

// dedupe across lenses (needs all findings at once)
const merged = new Map()
for (const f of raw) {
  const k = keyOf(f)
  if (!merged.has(k)) merged.set(k, { ...f, lenses: [f.lens] })
  else {
    const e = merged.get(k)
    if (!e.lenses.includes(f.lens)) e.lenses.push(f.lens)
    if (sevRank(f.severity) < sevRank(e.severity)) e.severity = f.severity   // keep the worst severity
  }
}
const deduped = [...merged.values()]
log(`${deduped.length} findings after dedupe`)

// ---------- Phase 3: Verify high-severity gap/flow claims against the code ----------
phase('Verify')
const isHighFlowOrGap = f => (f.type === 'broken-flow' || f.type === 'gap') && (f.severity === 'critical' || f.severity === 'high')
const eligible = deduped.filter(isHighFlowOrGap).sort((a, b) => sevRank(a.severity) - sevRank(b.severity))
const toVerify = eligible.slice(0, VERIFY_CAP)
const notVerified = eligible.slice(VERIFY_CAP)
if (notVerified.length) log(`Verifying top ${VERIFY_CAP} of ${eligible.length} high-severity claims. ${notVerified.length} marked not-auto-verified in the report.`)
const eligibleKeys = new Set(eligible.map(keyOf))
const verifyKeys = new Set(toVerify.map(keyOf))

const verdictResults = await parallel(toVerify.map(f => () =>
  agent(
    `Adversarially VERIFY this product-review claim by trying to REFUTE it against the actual code. Default to refuted:true if the claim turns out wrong.

Claim (${f.type}, ${f.severity}): ${f.title}
Where: ${f.where}
Evidence given: ${f.evidence}

Repo: ${REPO}. Open the relevant files/routes. Refute (refuted:true) if the capability/route/screen/handler ACTUALLY EXISTS, the flow IS closed, or the round-trip IS complete and the reviewer simply missed it. Confirm (refuted:false) only if the gap/broken step is real and you can point to the absence. Be specific in evidence.`,
    { label: `verify:${(f.title || '').slice(0, 36)}`, phase: 'Verify', schema: VERDICT, model: 'sonnet' }
  ).then(v => (v ? { key: keyOf(f), verdict: v } : null))
))
const verdicts = verdictResults.filter(Boolean)
const lostVerifiers = toVerify.length - verdicts.length
if (lostVerifiers) log(`${lostVerifiers} verification agent(s) failed. Those claims stay in as "unverified".`)
const verdictByKey = new Map(verdicts.map(v => [v.key, v.verdict]))

const survivors = []
let refuted = 0
for (const f of deduped) {
  const k = keyOf(f)
  if (verifyKeys.has(k)) {
    const v = verdictByKey.get(k)
    if (v && v.refuted) { refuted++; continue }              // false positive, drop it
    f.verified = v ? 'confirmed' : 'unverified'
    f.verifyNote = v ? v.reason : ''
  } else if (eligibleKeys.has(k)) {
    f.verified = 'not-auto-verified'                          // over the cap
  } else {
    f.verified = 'n/a'                                        // medium/low or risk/opportunity
  }
  survivors.push(f)
}
log(`${survivors.length} findings after verification (${refuted} refuted as false positives)`)

// ---------- Phase 4: Synthesize ----------
phase('Synthesize')
const synthesis = await agent(
  `Synthesize a product review into a single prioritized report. ${MODE === 'feature'
    ? `The review was for a PROPOSED feature: ${map.proposedFeature || NOTES || '(see brief)'}. Distinguish gaps the feature itself must close (in-scope) from adjacent gaps worth doing later.`
    : 'This was a whole-product audit.'}${lostLenses.length ? ` Note: the ${lostLenses.join(', ')} lens failed and contributed nothing.` : ''}

Findings (deduped + verified; "verified":"confirmed" survived an adversarial check; refuted ones already removed):
${JSON.stringify(survivors)}

Produce:
- summary: 2–4 sentences a founder reads first: the headline gaps/flow breaks and the single most important thing to fix.
- counts: findings by severity.
- findings: prioritized list (critical → low), where/recommendation concrete, near-duplicates merged. Carry over each finding's "verified" value.
- recommendedNextFeatures: 2–6 concrete, buildable features that close the most valuable gaps, each phrased as it could be handed to /autofeature, with a one-line "why".

Be honest about severity. If the product/feature is in good shape, say so plainly.`,
  { label: 'synthesize', phase: 'Synthesize', schema: SYNTHESIS, model: 'sonnet' }
)
if (!synthesis) throw new Error('product-review: the Synthesize agent returned nothing. Run it again (resume keeps the earlier phases).')

// ---------- Report (built in code) ----------
const findings = (synthesis.findings || []).slice().sort((a, b) => sevRank(a.severity) - sevRank(b.severity))
const counts = { critical: 0, high: 0, medium: 0, low: 0 }
for (const f of findings) if (f.severity in counts) counts[f.severity]++
const mark = f => f.verified === 'confirmed' ? '  ✓verified'
  : f.verified === 'not-auto-verified' ? '  ⚠not-auto-verified'
  : f.verified === 'unverified' ? '  ⚠unverified (check failed)'
  : ''
const repoName = REPO.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || REPO
const title = clean(A.title) || (MODE === 'feature'
  ? (map.proposedFeature || NOTES || 'proposed feature').split(/[.\n]/)[0].slice(0, 80)
  : repoName)
const groups = [
  ['critical', '🔴 CRITICAL'], ['high', '🟡 HIGH'], ['medium', '🟢 MEDIUM'], ['low', '⚪ LOW'],
]
const out = [
  `=== Product Review: ${title} ===`,
  `Mode:     ${MODE === 'feature' ? 'feature (pre-build)' : 'product (whole-product audit)'}`,
  `Mapped:   ${map.surfaces?.length || 0} surfaces, ${map.journeys?.length || 0} journeys   Live URL: ${SITE_URL || 'not checked'}`,
  `Verified: ${verdicts.length} high-severity claims checked against code, ${refuted} refuted as false positives${notVerified.length ? `, ${notVerified.length} over the cap and not auto-verified` : ''}`,
]
if (lostLenses.length) out.push(`Missing:  the ${lostLenses.join(', ')} lens failed and is not in this report`)
out.push('', synthesis.summary || '', '')
for (const [sev, label] of groups) {
  const items = findings.filter(f => f.severity === sev)
  if (!items.length) continue
  out.push(`${label} (${items.length})`)
  items.forEach((f, i) => out.push(`  ${i + 1}. ${f.title} — where: ${f.where} — fix: ${f.recommendation}${mark(f)}`))
}
const nextFeatures = synthesis.recommendedNextFeatures || []
out.push('', 'Recommended next features:')
out.push(nextFeatures.length ? nextFeatures.map(n => `  - ${n.title} — ${n.why}`).join('\n') : '  none')
const report = out.join('\n')

return {
  mode: MODE,
  mapped: { surfaces: map.surfaces?.length || 0, journeys: map.journeys?.length || 0 },
  refuted,
  capped: notVerified.length,
  ...synthesis,
  findings,
  counts,
  lost: { lenses: lostLenses, verifiers: lostVerifiers },
  dropped: { notAutoVerified: notVerified.map(f => ({ title: f.title, where: f.where, severity: f.severity })) },
  report,
}
