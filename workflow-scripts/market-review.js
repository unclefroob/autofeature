export const meta = {
  name: 'market-review',
  description: 'Market & fundability review: frame, research (market + gap + VC, cited), bear-case stress test, citation re-check, managing-partner investment memo',
  whenToUse: 'Started by /autofeature:market-review with args { repo, idea, notes, webResearch, maxVerify }',
  phases: [
    { title: 'Frame', detail: 'capture the idea into a venture brief', model: 'sonnet' },
    { title: 'Research', detail: 'market + market-gap + VC analysts in parallel (cited web research)', model: 'sonnet' },
    { title: 'Bear case', detail: 'adversarial skeptic stress-tests the thesis & claims', model: 'opus' },
    { title: 'Verify', detail: 're-fetch cited URLs and check they support the figure (web only)', model: 'sonnet' },
    { title: 'Synthesize', detail: 'managing-partner investment memo + verdict', model: 'opus' },
  ],
}

// Inputs. args arrives as an object; a JSON string is accepted too.
//   repo        (required) repo root; the Frame agent reads its README if it is a real project
//   idea        (required) the product or idea under review
//   notes       (optional) stated stage, traction, constraints
//   webResearch (optional, default true) false = model knowledge only, figures flagged unsourced
//   maxVerify   (optional, default 6, clamped to 1..12) how many cited URLs the Verify phase re-fetches
// Returns the memo fields plus `report`, the finished memo in the "Report output" format of
// adapted/market-review.md, and `dropped` (citations the Verify cap left unchecked).
let A = args || {}
if (typeof A === 'string') {
  try { A = JSON.parse(A) } catch (e) { throw new Error('market-review: args must be a JSON object with the fields listed above, not plain text.') }
}
const clean = v => {
  const s = v == null ? '' : String(v).trim()
  return (s.toLowerCase() === 'undefined' || s.toLowerCase() === 'null') ? '' : s
}
const REPO = clean(A.repo)
const IDEA = clean(A.idea)
const NOTES = clean(A.notes)
const WEB = A.webResearch !== false && String(A.webResearch).toLowerCase() !== 'false'
if (!REPO) throw new Error('market-review: args.repo is required (the repo root, usually the current directory).')
if (!IDEA) throw new Error('market-review: args.idea is required. Name the product or idea to review, then run it again.')

const VERIFY_DEFAULT = 6
const VERIFY_MAX = 12
const askedVerify = Number(A.maxVerify)
let VERIFY_CAP = Number.isFinite(askedVerify) && askedVerify > 0 ? Math.floor(askedVerify) : VERIFY_DEFAULT
if (VERIFY_CAP > VERIFY_MAX) {
  log(`maxVerify ${VERIFY_CAP} is above the limit, using ${VERIFY_MAX}`)
  VERIFY_CAP = VERIFY_MAX
}

const webLine = WEB
  ? 'Use WebSearch and WebFetch to ground every quantitative claim in a real, recent source. Cite sources as { claim, url, note }. Mark anything you cannot source as "unsourced" and lower confidence. NEVER fabricate numbers, competitors, or funding comps.'
  : 'Web research is DISABLED. Reason from general knowledge, but tag every market size / competitor / funding figure as "model-knowledge-only — verify" and set confidence low. Do not present guesses as facts.'

// ---------- schemas ----------
const SRC = { type: 'array', items: { type: 'object', properties: { claim: { type: 'string' }, url: { type: 'string' }, note: { type: 'string' } } } }
const VENTURE_BRIEF = {
  type: 'object', required: ['product', 'problem', 'icp'],
  properties: {
    product: { type: 'string' }, oneLiner: { type: 'string' }, problem: { type: 'string' },
    icp: { type: 'string' }, businessModelGuess: { type: 'string' }, stage: { type: 'string' }, tractionNotes: { type: 'string' },
  },
}
const MARKET = {
  type: 'object', required: ['usefulnessVerdict', 'marketSize', 'confidence'],
  properties: {
    problem: { type: 'string' }, painkillerOrVitamin: { type: 'string' },
    alternatives: { type: 'array', items: { type: 'string' } },
    demandSignals: { type: 'array', items: { type: 'string' } },
    marketSize: { type: 'object', properties: { tam: { type: 'string' }, sam: { type: 'string' }, som: { type: 'string' }, method: { type: 'string' }, year: { type: 'string' } } },
    tailwinds: { type: 'array', items: { type: 'string' } },
    usefulnessVerdict: { type: 'string' }, sources: SRC, confidence: { type: 'string' },
  },
}
const GAP = {
  type: 'object', required: ['gapVerdict', 'confidence'],
  properties: {
    competitors: { type: 'array', items: { type: 'object', properties: {
      name: { type: 'string' }, type: { type: 'string' }, positioning: { type: 'string' }, pricing: { type: 'string' },
      tractionOrFunding: { type: 'string' }, strength: { type: 'string' }, weakness: { type: 'string' }, url: { type: 'string' } } } },
    whiteSpace: { type: 'array', items: { type: 'string' } },
    differentiation: { type: 'string' }, moat: { type: 'string' }, copyability: { type: 'string' }, whyNow: { type: 'string' },
    gapVerdict: { type: 'string' }, sources: SRC, confidence: { type: 'string' },
  },
}
const VC = {
  type: 'object', required: ['fundability', 'confidence'],
  properties: {
    ventureScale: { type: 'object', properties: { verdict: { type: 'string' }, why: { type: 'string' } } },
    businessModel: { type: 'string' }, unitEconomics: { type: 'string' }, stageBenchmark: { type: 'string' },
    comparableRaises: { type: 'array', items: { type: 'object', properties: {
      company: { type: 'string' }, stage: { type: 'string' }, amount: { type: 'string' }, valuation: { type: 'string' },
      investors: { type: 'string' }, year: { type: 'string' }, url: { type: 'string' } } } },
    partnerObjections: { type: 'array', items: { type: 'string' } },
    fundability: { type: 'object', properties: {
      fundable: { type: 'string' }, stage: { type: 'string' }, checkRange: { type: 'string' }, valuationBallpark: { type: 'string' },
      milestones: { type: 'array', items: { type: 'string' } }, altFunding: { type: 'array', items: { type: 'string' } } } },
    sources: SRC, confidence: { type: 'string' },
  },
}
const BEAR = {
  type: 'object', required: ['bearThesis', 'killShots', 'confidence'],
  properties: {
    bearThesis: { type: 'string' },
    weakestClaims: { type: 'array', items: { type: 'object', properties: { claim: { type: 'string' }, fromAnalyst: { type: 'string' }, why: { type: 'string' }, howToTest: { type: 'string' } } } },
    graveyards: { type: 'array', items: { type: 'object', properties: { who: { type: 'string' }, whatHappened: { type: 'string' }, whyFailed: { type: 'string' }, url: { type: 'string' } } } },
    killShots: { type: 'array', items: { type: 'string' } },
    preMortem: { type: 'string' }, passReasons: { type: 'array', items: { type: 'string' } }, confidence: { type: 'string' },
  },
}
const MEMO = {
  type: 'object', required: ['verdict', 'summary', 'fundability'],
  properties: {
    verdict: { type: 'object', properties: { useful: { type: 'string' }, marketGap: { type: 'string' }, fundable: { type: 'string' } } },
    summary: { type: 'string' }, usefulness: { type: 'string' }, marketGap: { type: 'string' },
    fundability: { type: 'object', properties: {
      verdict: { type: 'string' }, stage: { type: 'string' }, checkRange: { type: 'string' }, valuationBallpark: { type: 'string' },
      milestones: { type: 'array', items: { type: 'string' } }, altFunding: { type: 'array', items: { type: 'string' } } } },
    risks: { type: 'array', items: { type: 'string' } }, nextSteps: { type: 'array', items: { type: 'string' } },
    investorOnePager: { type: 'string' }, confidence: { type: 'string' },
    citationsChecked: { type: 'object', properties: { confirmed: { type: 'number' }, unconfirmed: { type: 'number' }, dead: { type: 'number' }, stale: { type: 'number' } } },
  },
}
// 'dead' = URL didn't resolve; 'unconfirmed' = page loaded but the figure is absent or different;
// 'confirmed' = page loads AND states the figure. Keep the three distinct: a real page that doesn't
// say what was claimed is the most useful signal.
const CLAIM_VERDICT = {
  type: 'object', required: ['supported', 'reason'],
  properties: {
    supported: { type: 'string', enum: ['confirmed', 'unconfirmed', 'dead'] },
    reason: { type: 'string' }, foundFigure: { type: 'string' }, stale: { type: 'boolean' },
  },
}

// ---------- Phase 1: Frame ----------
phase('Frame')
const brief = await agent(
  `Frame this for a market & fundability review. Distill a venture brief.

Idea/product (from the user): ${IDEA}
${NOTES ? `Stated stage/traction/constraints: ${NOTES}` : ''}
Repo: ${REPO}. If it's a real project, read the README / landing copy to ground what the product actually is, who it's for, and the problem it solves. If it's just an idea, work from the description.

Return: product, oneLiner, problem, icp (ideal customer), businessModelGuess, stage (idea|prototype|mvp|launched|revenue), tractionNotes (anything the user said about users/revenue/signups).`,
  { label: 'frame', phase: 'Frame', schema: VENTURE_BRIEF, model: 'sonnet' }
)
if (!brief) throw new Error('market-review: the Frame agent returned nothing, so there is no venture brief to research. Run it again.')
const briefJson = JSON.stringify(brief)
log(`Framed: ${brief.oneLiner || brief.product || IDEA}`)

// ---------- Phase 2: Research (3 registered analysts in parallel; barrier so the bear sees all) ----------
phase('Research')
const analystInput = `${webLine}
Web research: ${WEB ? 'enabled' : 'disabled'}
Repo: ${REPO}
Venture brief: ${briefJson}`
const [market, gap, vc] = await parallel([
  () => agent(
    `${analystInput}

Run your usefulness, demand and market-size assessment on this brief and return the structured contract with sources[] and a confidence level.`,
    { label: 'research:market', phase: 'Research', schema: MARKET, model: 'sonnet', agentType: 'autofeature:market-analyst' }
  ),
  () => agent(
    `${analystInput}

Run your competition, white-space and defensibility assessment on this brief and return the structured contract with sources[] and a confidence level.`,
    { label: 'research:gap', phase: 'Research', schema: GAP, model: 'sonnet', agentType: 'autofeature:market-gap-analyst' }
  ),
  () => agent(
    `${analystInput}

Run your fundability assessment on this brief and return the structured contract with sources[] and a confidence level. Take the current year from today's date, not from memory.`,
    { label: 'research:vc', phase: 'Research', schema: VC, model: 'sonnet', agentType: 'autofeature:vc-analyst' }
  ),
])
const lostAnalysts = [['market', market], ['gap', gap], ['vc', vc]].filter(([, r]) => !r).map(([k]) => k)
if (lostAnalysts.length === 3) throw new Error('market-review: all three analysts failed, so there is nothing to stress-test. Run it again.')
if (lostAnalysts.length) log(`Lost ${lostAnalysts.length} of 3 analysts (${lostAnalysts.join(', ')}). The memo is told which sections have no research behind them.`)

// aggregate sources across analysts
const allSources = [market, gap, vc].filter(Boolean).flatMap(a => a.sources || [])
const distinctUrls = new Set(allSources.map(s => (s.url || '').trim()).filter(Boolean))
log(`Research done: ${distinctUrls.size} distinct sources cited (market/${market?.confidence || '?'}, gap/${gap?.confidence || '?'}, vc/${vc?.confidence || '?'})`)

const missing = k => `(missing: the ${k} analyst failed, treat this dimension as unresearched)`

// ---------- Phase 3: Bear case ----------
phase('Bear case')
const bear = await agent(
  `${WEB ? 'Web research is enabled. Use WebSearch/WebFetch to find startups that tried this and died, and cite them.' : 'Web research is disabled. Reason from general knowledge and tag every graveyard as unverified.'}
Repo: ${REPO}
Venture brief: ${briefJson}
Market findings: ${market ? JSON.stringify(market) : missing('market')}
Gap findings: ${gap ? JSON.stringify(gap) : missing('gap')}
VC findings: ${vc ? JSON.stringify(vc) : missing('vc')}

Build your bear case against this brief and these findings, and return the structured contract.`,
  { label: 'bear', phase: 'Bear case', schema: BEAR, model: 'opus', agentType: 'autofeature:bear-case-analyst' }
)
if (!bear) log('The bear-case agent failed. The memo is told there was no adversarial pass.')

// ---------- Phase 4: Verify citations (web only) ----------
// The bear case checks plausibility, not citation validity. This pass re-opens cited URLs and
// confirms they support the stated figure. Funding comps go first: they are the easiest to fabricate.
let verified = []
let notRechecked = []
let lostVerifiers = 0
const citeCounts = { confirmed: 0, unconfirmed: 0, dead: 0, stale: 0 }
if (WEB) {
  phase('Verify')
  const compClaims = (vc?.comparableRaises || []).filter(c => c && c.url).map(c => ({
    kind: 'comp', url: c.url,
    what: `${c.company || '?'} ${c.stage || ''} ${c.amount || ''} @ ${c.valuation || '?'} (${c.year || '?'})`.replace(/\s+/g, ' ').trim(),
  }))
  const sourceClaims = allSources.filter(s => s && s.url).map(s => ({ kind: 'source', url: s.url, what: s.claim || s.note || 'cited figure' }))
  const seenU = new Set()
  const candidates = [...compClaims, ...sourceClaims].filter(c => {
    const u = (c.url || '').trim(); if (!u || seenU.has(u)) return false; seenU.add(u); return true
  })
  const toVerify = candidates.slice(0, VERIFY_CAP)
  notRechecked = candidates.slice(VERIFY_CAP)
  if (notRechecked.length) log(`Verifying ${toVerify.length} of ${candidates.length} citations. ${notRechecked.length} not re-checked (listed in the memo and in dropped.notRechecked).`)
  const results = await parallel(toVerify.map(c => () =>
    agent(
      `Re-fetch this URL with WebFetch and judge whether the page actually CONTAINS and SUPPORTS the cited claim. Do not trust the citation, open it.
URL: ${c.url}
Cited for: "${c.what}"
supported = "confirmed" only if the page loads AND states the figure/fact; "unconfirmed" if it loads but the number is absent or different; "dead" if it 404s or doesn't resolve. foundFigure = the actual number on the page (or ''). stale = true if the supporting figure is clearly >18 months old.`,
      { label: `verify:${c.kind}`, phase: 'Verify', schema: CLAIM_VERDICT, model: 'sonnet' }
    ).then(v => (v ? { ...c, ...v } : null))
  ))
  verified = results.filter(Boolean)
  lostVerifiers = toVerify.length - verified.length
  if (lostVerifiers) {
    log(`${lostVerifiers} citation check(s) failed and count as not re-checked`)
    const done = new Set(verified.map(v => v.url))
    notRechecked = [...toVerify.filter(c => !done.has(c.url)), ...notRechecked]
  }
  for (const v of verified) {
    if (v.supported === 'confirmed') citeCounts.confirmed++
    else if (v.supported === 'dead') citeCounts.dead++
    else citeCounts.unconfirmed++
    if (v.stale) citeCounts.stale++
  }
  log(`Citations: ${citeCounts.confirmed} confirmed, ${citeCounts.unconfirmed} unconfirmed, ${citeCounts.dead} dead${citeCounts.stale ? `, ${citeCounts.stale} stale` : ''}`)
}

// ---------- Phase 5: Synthesize ----------
phase('Synthesize')
const memo = await agent(
  `[MANAGING PARTNER] Write the investment memo. Weigh the bull case (market/gap/vc) against the bear case and reach a BALANCED, decisive verdict. DOWNGRADE or DROP any bull claim the bear successfully undercut. Be explicit about confidence and that estimates need the founder's validation.

Venture brief: ${briefJson}
Market: ${market ? JSON.stringify(market) : missing('market')}
Gap: ${gap ? JSON.stringify(gap) : missing('gap')}
VC: ${vc ? JSON.stringify(vc) : missing('vc')}
Bear: ${bear ? JSON.stringify(bear) : '(missing: the bear-case pass failed, so no claim has been stress-tested; lower overall confidence)'}
Distinct sources cited so far: ${distinctUrls.size}
Citation re-verification (${WEB ? 'on' : 'off — figures unverified'}): ${JSON.stringify(citeCounts)}
Per-citation verdicts (re-fetched URLs): ${JSON.stringify(verified)}
Citations NOT re-checked (over the cap or the check failed): ${JSON.stringify(notRechecked.map(c => c.url))}

DOWNGRADE confidence and append a "⚠ unverified" tag to any figure whose citation came back "unconfirmed" or "dead"; append "⚠ stale" to a confirmed comp >18 months old; append "⚠ not re-checked" to a figure whose citation is in the not-re-checked list. KEEP unverifiable comps in the memo with the loud tag, don't drop the lead. Treat an unverified citation exactly like a claim the bear successfully undercut.

Produce:
- verdict: { useful: "yes|no|partly — one line", marketGap: "clear|contested|none — one line", fundable: "yes|no|conditional — one line" }
- summary: 3–5 sentences a founder reads first, the honest bottom line.
- usefulness: the usefulness call with the demand evidence, painkiller/vitamin, and market size TAM/SAM/SOM with method (tag high-stakes figures inline).
- marketGap: the gap (or lack of one), competitors/substitutes, the wedge, moat & copyability, why-now, and how contested.
- fundability: { verdict, stage, checkRange, valuationBallpark, milestones[], altFunding[] }, reconciled with the bear case.
- risks: top risks (merge VC objections + bear kill-shots; dedupe).
- nextSteps: 3–6 concrete next actions (validate X, build Y, talk to Z investors, hit milestone M).
- investorOnePager: a tight, honest paragraph for an investor (problem, who, wedge, why-now, the ask), no hype.
- citationsChecked: copy the counts object above ({ confirmed, unconfirmed, dead, stale }).
- confidence: overall + what would raise it.

Be honest above all. If the answer is "useful but NOT venture-fundable," say exactly that and point to the right funding path.`,
  { label: 'synthesize', phase: 'Synthesize', schema: MEMO, model: 'opus' }
)
if (!memo) throw new Error('market-review: the managing-partner memo agent returned nothing. Run it again (resume keeps the research).')

// ---------- Report (built in code) ----------
const verdictByUrl = new Map(verified.map(v => [(v.url || '').trim(), v]))
const notRecheckedUrls = new Set(notRechecked.map(c => (c.url || '').trim()))
const tagFor = url => {
  const u = (url || '').trim()
  if (!WEB || !u) return ''
  const v = verdictByUrl.get(u)
  if (v) {
    if (v.supported === 'confirmed') return v.stale ? ' [stale]' : ' [verified ✓]'
    return ' [unverified ⚠]'
  }
  return notRecheckedUrls.has(u) ? ' [not re-checked]' : ''
}
const v = memo.verdict || {}
const f = memo.fundability || {}
const ms = market?.marketSize || {}
const indent = (text, pad = '  ') => String(text || '').split('\n').map(l => pad + l).join('\n')
const bullets = (xs, none) => (xs && xs.length ? xs.map(x => `  - ${x}`).join('\n') : `  ${none}`)
const comps = (vc?.comparableRaises || []).map(c =>
  `${c.company || '?'} ${c.stage || ''} ${c.amount || ''} @ ${c.valuation || '?'} (${c.year || '?'})`.replace(/\s+/g, ' ').trim() + tagFor(c.url))
const graveyards = (bear?.graveyards || []).map(g => `${g.who || '?'}: ${g.whatHappened || ''}${g.whyFailed ? ` (why: ${g.whyFailed})` : ''}${g.url ? ` ${g.url}` : ''}`)
const seenSrc = new Set()
const sourceLines = allSources.filter(s => {
  const key = `${(s.url || '').trim()}|${s.claim || ''}`
  if (seenSrc.has(key)) return false
  seenSrc.add(key); return true
}).map(s => `  - ${s.claim || s.note || 'source'} — ${s.url || 'no url'}${tagFor(s.url)}`)

const reverified = WEB
  ? `Re-verified: ${citeCounts.confirmed} ✓ confirmed / ${citeCounts.unconfirmed} ⚠ unconfirmed / ${citeCounts.dead} ✗ dead${citeCounts.stale ? ` · ${citeCounts.stale} stale` : ''}${notRechecked.length ? ` · ${notRechecked.length} not re-checked` : ''}`
  : 'Re-verified: off (web research disabled, every figure is unsourced)'

const out = [
  `=== Market Review: ${brief.product || IDEA} ===`,
  `Stage: ${brief.stage || 'unknown'}   Web research: ${WEB ? 'on' : 'off'}`,
  `Sources cited: ${distinctUrls.size}  ·  ${reverified}`,
]
if (lostAnalysts.length || !bear) {
  out.push(`Missing passes: ${[...lostAnalysts.map(k => `${k} analyst`), ...(bear ? [] : ['bear case'])].join(', ')} failed and are not in this memo.`)
}
out.push(
  '',
  'VERDICT',
  `  Useful?       ${v.useful || 'n/a'}`,
  `  Market gap?   ${v.marketGap || 'n/a'}`,
  `  Fundable?     ${v.fundable || 'n/a'}`,
  '',
  'Bottom line',
  indent(memo.summary),
  '',
  '1. Useful?',
  indent(memo.usefulness || market?.usefulnessVerdict || 'n/a'),
)
if (market) {
  out.push(`  Market size (${ms.year || 'year n/a'}): TAM ${ms.tam || '?'} · SAM ${ms.sam || '?'} · SOM ${ms.som || '?'}${ms.method ? `. Method: ${ms.method}` : ''}`)
}
out.push(
  '',
  '2. Market gap?',
  indent(memo.marketGap || gap?.gapVerdict || 'n/a'),
  '',
  '3. Fundable?',
  `  Verdict:        ${f.verdict || 'n/a'}`,
  `  Likely stage:   ${f.stage || '?'}  ·  Check: ${f.checkRange || '?'}  ·  Valuation: ${f.valuationBallpark || '?'}`,
  `  Comparable raises: ${comps.length ? comps.join('; ') : 'none sourced'}`,
  `  Milestones to unlock it: ${(f.milestones || []).join('; ') || 'n/a'}`,
  `  If not VC:      ${(f.altFunding || []).join('; ') || 'n/a'}`,
  '',
  'Top risks',
  bullets(memo.risks, 'none listed'),
  '',
  'Bear case',
  `  - Kill-shots: ${(bear?.killShots || []).join('; ') || 'none'}`,
  `  - Graveyards: ${graveyards.length ? graveyards.join('; ') : 'none found'}`,
  '',
  'Next steps',
  (memo.nextSteps || []).map((s, i) => `  ${i + 1}. ${s}`).join('\n') || '  none',
  '',
  'Investor one-pager',
  indent(memo.investorOnePager || 'n/a'),
  '',
  `Sources (${sourceLines.length})`,
  sourceLines.length ? sourceLines.join('\n') : '  none',
  '',
  '⚠ Estimates are decision-support, not verified fact. Validate market size, comps, and demand before',
  '  betting on them. This is not financial advice or a guarantee of funding.',
)
const report = out.join('\n')

return {
  idea: IDEA,
  web: WEB,
  brief,
  ...memo,
  sourcesCited: distinctUrls.size,
  sources: allSources,
  citationsChecked: citeCounts,        // counted in code; overrides any model value
  verifiedCitations: verified,
  bear: { killShots: bear?.killShots || [], graveyards: bear?.graveyards || [] },
  lost: { analysts: lostAnalysts, bear: !bear, verifiers: lostVerifiers },
  dropped: { notRechecked, verifyCap: VERIFY_CAP },
  report,
}
