export const meta = {
  name: 'patterns-census',
  description: 'Coding-pattern census: map the repo, run the four census groups in parallel, merge and dedupe per dimension in code, build the audit report',
  whenToUse: 'Started by /autofeature:patterns (audit mode, or a scoped census for fix mode) with args { repo, methodology, patternsFile, patternsStatus, focus, date }',
  phases: [
    { title: 'Map', detail: 'surface map: structure, tooling, docs, era spread', model: 'sonnet' },
    { title: 'Census', detail: 'four census groups (A-D) in parallel', model: 'sonnet' },
    { title: 'Merge', detail: 'dedupe per dimension, rank drift, build the audit report' },
  ],
}

// Inputs. args arrives as an object; a JSON string is accepted too.
//   repo           (required) repo root
//   methodology    (required) absolute path to adapted/feature-patterns-audit.md (agents read it)
//   patternsFile   (optional) path to an existing .autofeature/patterns.md
//   patternsStatus (optional) 'DRAFT' | 'ACTIVE' | '' (an ACTIVE canon is checked against, not rewritten)
//   focus          (optional) one drift area to census instead of the whole repo (fix mode)
//   date           (optional) YYYY-MM-DD for the report header (scripts cannot read the clock)
// Returns { surfaceMap, dimensions, helpers, securitySmells, perfSmells, deadScaffolding, urgent,
//   decisions, counts, auditReport, report, lost }. `auditReport` is the full markdown for
// .autofeature/patterns-audit-[date].md; `report` is the short summary for the user.
let A = args || {}
if (typeof A === 'string') {
  try { A = JSON.parse(A) } catch (e) { throw new Error('patterns-census: args must be a JSON object with the fields listed above, not plain text.') }
}
const clean = v => {
  const s = v == null ? '' : String(v).trim()
  return (s.toLowerCase() === 'undefined' || s.toLowerCase() === 'null') ? '' : s
}
const REPO = clean(A.repo)
const METHOD = clean(A.methodology)
const PATTERNS_FILE = clean(A.patternsFile)
const PATTERNS_STATUS = clean(A.patternsStatus).toUpperCase()
const FOCUS = clean(A.focus)
const DATE = clean(A.date)
if (!REPO) throw new Error('patterns-census: args.repo is required (the repo root, usually the current directory).')
if (!METHOD) throw new Error('patterns-census: args.methodology is required (the absolute path to adapted/feature-patterns-audit.md in the plugin).')

const MAX_DRIFT_PER_DIMENSION = 6   // drift examples shown per dimension in the report (all are returned)
const SEV = { high: 0, medium: 1, low: 2 }
const ICON = { high: '🔴', medium: '🟡', low: '🟢' }
const sevRank = s => (s in SEV ? SEV[s] : 3)

const DIMENSION_NAMES = {
  1: 'Layering & structure', 2: 'Route/handler style', 3: 'Input validation', 4: 'AuthN/AuthZ & scoping',
  5: 'Errors & response envelope', 6: 'Data access', 7: 'Dates & timezones', 8: 'Logging & observability',
  9: 'Naming & files', 10: 'Testing',
}
const GROUPS = [
  { key: 'A', dims: [1, 2, 9, 10], extra: '' },
  { key: 'B', dims: [3, 4], extra: 'You also own the canonical-helper hunt (helpers that answer a recurring question, and their hand-rolled twins) and sampled security smells.' },
  { key: 'C', dims: [5, 8], extra: 'You also own the dead-scaffolding hunt, each item with zero-usage evidence.' },
  { key: 'D', dims: [6, 7], extra: 'You also own sampled performance smells.' },
]

// ---------- schemas ----------
const SURFACE_MAP = {
  type: 'object', required: ['structure'],
  properties: {
    structure: { type: 'string' }, language: { type: 'string' }, deps: { type: 'string' },
    tooling: { type: 'string' }, docs: { type: 'string' }, eraSpread: { type: 'string' },
  },
}
const SMELL = { type: 'object', required: ['severity', 'finding'],
  properties: { severity: { type: 'string', enum: ['high', 'medium', 'low'] }, finding: { type: 'string' }, evidence: { type: 'string' } } }
const CENSUS = {
  type: 'object', required: ['dimensions'],
  properties: {
    filesSampled: { type: 'number' },
    dimensions: { type: 'array', items: { type: 'object', required: ['number', 'variants', 'canonStatus'],
      properties: {
        number: { type: 'number' },
        variants: { type: 'array', items: { type: 'object', required: ['name'],
          properties: { name: { type: 'string' }, count: { type: 'string' }, newestEra: { type: 'boolean' } } } },
        dominant: { type: 'string' },
        canonStatus: { type: 'string', enum: ['canonical', 'proposed', 'silent'] },
        canonical: { type: 'string' },
        recommendation: { type: 'string' },
        options: { type: 'array', items: { type: 'string' } },
        evidence: { type: 'string' },
        drift: { type: 'array', items: { type: 'object', required: ['file', 'note', 'severity'],
          properties: { file: { type: 'string' }, line: { type: 'number' }, note: { type: 'string' },
            severity: { type: 'string', enum: ['high', 'medium', 'low'] } } } },
      } } },
    helpers: { type: 'array', items: { type: 'object', required: ['question', 'helper'],
      properties: { question: { type: 'string' }, helper: { type: 'string' },
        twins: { type: 'array', items: { type: 'string' } } } } },
    securitySmells: { type: 'array', items: SMELL },
    perfSmells: { type: 'array', items: SMELL },
    deadScaffolding: { type: 'array', items: { type: 'object', required: ['item', 'evidence'],
      properties: { item: { type: 'string' }, evidence: { type: 'string' } } } },
  },
}

// ---------- Phase 1: Map ----------
phase('Map')
const surfaceMap = await agent(
  `Read the "Audit procedure" step 1 of ${METHOD} and produce the surface map for the repo at ${REPO}:
- structure: src/ structure (top 2 levels) with file counts per layer directory
- language (TS/JS/mixed); deps: framework + validation + logging deps from package.json (or the stack's equivalent)
- tooling: configs present and whether anything RUNS them: eslint/prettier/tsconfig strictness, husky/lint-staged, CI workflows
- docs: convention docs (CLAUDE.md, ARCHITECTURE.md, CONTRIBUTING.md, docs/), one line on what each prescribes
- eraSpread: for each main source directory, \`git log --diff-filter=A --format=%ad --date=short\` on a few files; report oldest/newest so census agents can sample across eras
Paths + counts + one-liners only.`,
  { label: 'map', phase: 'Map', schema: SURFACE_MAP, model: 'sonnet', agentType: 'Explore' }
)
if (!surfaceMap) throw new Error('patterns-census: the Map agent returned nothing. Run it again.')
const mapJson = JSON.stringify(surfaceMap)

// ---------- Phase 2: Census (four fixed groups) ----------
phase('Census')
const canonLine = PATTERNS_FILE
  ? `An existing patterns file (${PATTERNS_STATUS || 'status unknown'}) is at ${PATTERNS_FILE}. Read it, and report drift against it as well as against the repo's own majority.`
  : 'There is no patterns file yet.'
const censusResults = await parallel(GROUPS.map(g => () =>
  agent(
    `Read ${METHOD} in full: dimensions table, canon selection rules, severity rubric. You own census group ${g.key}: dimensions ${g.dims.map(d => `${d} (${DIMENSION_NAMES[d]})`).join(', ')}. ${g.extra}
Repo: ${REPO}
Surface map: ${mapJson}
${canonLine}
${FOCUS ? `Scope: census ONLY the drift area "${FOCUS}". Return only the dimensions it touches.` : ''}

Sample at least 12 files for your dimensions, spread across old / mid / new eras per the map. For each dimension return: number, variants found (rough counts, grep is fine; newestEra true for the variant the newest files use), the dominant variant, and 2-3 drift examples (file, line, what is done differently, severity high/medium/low per the rubric: high = 🔴, medium = 🟡, low = 🟢).
Apply the canon selection rules per dimension yourself: canonStatus "canonical" (dominant and sound; put the form in canonical), "proposed" (contested or dominant-but-deprecated; give options and a recommendation with evidence), or "silent" (no signal).

Census, not lint: strongest evidence only, no exhaustive listings. Read-only.`,
    { label: `census:${g.key}`, phase: 'Census', schema: CENSUS, model: 'sonnet' }
  ).then(r => (r ? { group: g.key, ...r } : null))
))
const lost = GROUPS.filter((g, i) => !censusResults[i]).map(g => g.key)
const lostDims = GROUPS.filter(g => lost.includes(g.key)).flatMap(g => g.dims)
if (lost.length) log(`Lost ${lost.length} of 4 census groups (${lost.join(', ')}). Dimensions ${lostDims.join(', ')} are not covered.`)
const census = censusResults.filter(Boolean)
if (!census.length) throw new Error('patterns-census: all four census groups failed. Run it again (resume keeps the map).')

// ---------- Phase 3: Merge (in code) ----------
phase('Merge')
const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
const statusRank = { proposed: 0, canonical: 1, silent: 2 }   // a contested call wins over a clean one

const dimMap = new Map()
for (const c of census) {
  for (const d of c.dimensions || []) {
    const n = Number(d.number)
    if (!Number.isFinite(n)) continue
    if (!dimMap.has(n)) {
      dimMap.set(n, { number: n, name: DIMENSION_NAMES[n] || `Dimension ${n}`, groups: [c.group],
        variants: [], dominant: d.dominant || '', canonStatus: d.canonStatus, canonical: d.canonical || '',
        recommendation: d.recommendation || '', options: [...(d.options || [])], evidence: d.evidence || '', drift: [] })
    } else {
      const e = dimMap.get(n)
      if (!e.groups.includes(c.group)) e.groups.push(c.group)
      if ((statusRank[d.canonStatus] ?? 3) < (statusRank[e.canonStatus] ?? 3)) {
        e.canonStatus = d.canonStatus
        e.recommendation = d.recommendation || e.recommendation
      }
      if (!e.dominant) e.dominant = d.dominant || ''
      if (!e.canonical) e.canonical = d.canonical || ''
      for (const o of d.options || []) if (!e.options.includes(o)) e.options.push(o)
      if (d.evidence && !e.evidence.includes(d.evidence)) e.evidence = [e.evidence, d.evidence].filter(Boolean).join(' ')
    }
    const e = dimMap.get(n)
    for (const v of d.variants || []) {
      const ex = e.variants.find(x => norm(x.name) === norm(v.name))
      if (!ex) e.variants.push({ ...v })
      else if (v.newestEra) ex.newestEra = true
    }
    for (const f of d.drift || []) {
      const loc = f.line ? `${f.file}:${f.line}` : f.file
      const ex = e.drift.find(x => x.loc === loc)
      if (!ex) e.drift.push({ loc, note: f.note, severity: f.severity })
      else if (sevRank(f.severity) < sevRank(ex.severity)) ex.severity = f.severity
    }
  }
}
const dimensions = [...dimMap.values()].sort((a, b) => a.number - b.number)
for (const d of dimensions) d.drift.sort((a, b) => sevRank(a.severity) - sevRank(b.severity))

const dedupeBy = (items, keyFn) => {
  const seen = new Map()
  for (const it of items) {
    const k = keyFn(it)
    if (!k) continue
    const ex = seen.get(k)
    if (!ex) seen.set(k, { ...it })
    else if (it.severity && sevRank(it.severity) < sevRank(ex.severity)) ex.severity = it.severity
  }
  return [...seen.values()]
}
const helperMap = new Map()
for (const h of census.flatMap(c => c.helpers || [])) {
  const k = norm(h.helper)
  if (!k) continue
  if (!helperMap.has(k)) helperMap.set(k, { question: h.question, helper: h.helper, twins: [...(h.twins || [])] })
  else for (const t of h.twins || []) if (!helperMap.get(k).twins.includes(t)) helperMap.get(k).twins.push(t)
}
const helpers = [...helperMap.values()]
const securitySmells = dedupeBy(census.flatMap(c => c.securitySmells || []), s => norm(s.finding)).sort((a, b) => sevRank(a.severity) - sevRank(b.severity))
const perfSmells = dedupeBy(census.flatMap(c => c.perfSmells || []), s => norm(s.finding)).sort((a, b) => sevRank(a.severity) - sevRank(b.severity))
const deadScaffolding = dedupeBy(census.flatMap(c => c.deadScaffolding || []), s => norm(s.item))

const urgent = securitySmells.filter(s => s.severity === 'high')
const decisions = dimensions.filter(d => d.canonStatus === 'proposed')
const canonCount = dimensions.filter(d => d.canonStatus === 'canonical').length
const allDrift = dimensions.flatMap(d => d.drift.map(x => ({ ...x, dimension: d.name })))
const counts = { high: 0, medium: 0, low: 0 }
for (const x of [...allDrift, ...securitySmells, ...perfSmells]) if (x.severity in counts) counts[x.severity]++
const driftFindings = allDrift.length + securitySmells.length + perfSmells.length
const ranked = dimensions.filter(d => d.drift.length).map(d => ({
  name: d.name, worst: d.drift[0].severity, count: d.drift.length,
})).sort((a, b) => sevRank(a.worst) - sevRank(b.worst) || b.count - a.count)
log(`Merged: ${canonCount} dimensions with a clear canon, ${decisions.length} decisions open, ${driftFindings} drift findings`)

// Full audit report in the format of adapted/feature-patterns-audit.md "Audit report — format".
const smellTable = rows => rows.length
  ? ['| Severity | Finding | Evidence |', '|---|---|---|', ...rows.map(s => `| ${ICON[s.severity] || ''} ${s.severity} | ${s.finding} | ${s.evidence || ''} |`)].join('\n')
  : 'None sampled.'
const md = [
  `# Patterns audit — ${REPO.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || REPO}${DATE ? ` — ${DATE}` : ''}`,
  FOCUS ? `Scope: ${FOCUS}` : 'Scope: whole repo',
  '',
]
if (urgent.length) {
  md.push('## ⚠ Exploitable now (read first)', ...urgent.map(s => `- ${s.finding}${s.evidence ? ` (${s.evidence})` : ''}`),
    'This audit samples; it does not prove absence. Run security-review for depth.', '')
}
md.push(
  '## 1. Repo shape',
  `- Structure: ${surfaceMap.structure || 'n/a'}`,
  `- Language: ${surfaceMap.language || 'n/a'}`,
  `- Dependencies: ${surfaceMap.deps || 'n/a'}`,
  `- Tooling (and what runs it): ${surfaceMap.tooling || 'n/a'}`,
  `- Convention docs: ${surfaceMap.docs || 'n/a'}`,
  `- Era spread: ${surfaceMap.eraSpread || 'n/a'}`,
  '',
  '## 2. Census per dimension',
)
for (const d of dimensions) {
  const status = d.canonStatus === 'proposed' ? '⚖ PROPOSED' : d.canonStatus === 'canonical' ? 'Canonical' : 'Silent'
  md.push(
    `### ${d.number}. ${d.name} (${status})`,
    `Variants: ${d.variants.map(v => `${v.name}${v.count ? ` (${v.count})` : ''}${v.newestEra ? ' [newest era]' : ''}`).join('; ') || 'n/a'}`,
    `Dominant: ${d.dominant || 'n/a'}`,
  )
  if (d.canonical) md.push(`Canonical: ${d.canonical}`)
  if (d.evidence) md.push(`Evidence: ${d.evidence}`)
  const shown = d.drift.slice(0, MAX_DRIFT_PER_DIMENSION)
  if (shown.length) md.push('Drift:', ...shown.map(x => `- ${ICON[x.severity] || ''} ${x.loc}: ${x.note}`))
  if (d.drift.length > shown.length) md.push(`- (+${d.drift.length - shown.length} more drift examples in the workflow result)`)
  md.push('')
}
if (lostDims.length) md.push(`Not covered (census group ${lost.join(', ')} failed): dimensions ${lostDims.join(', ')}`, '')
md.push(
  '### Canonical-helper registry candidates',
  helpers.length ? ['| Question | Helper | Hand-rolled twins |', '|---|---|---|', ...helpers.map(h => `| ${h.question} | \`${h.helper}\` | ${h.twins.join(', ') || 'none found'} |`)].join('\n') : 'None found.',
  '',
  '## 3. Security smells (sampled)',
  smellTable(securitySmells),
  '',
  '## 3. Performance smells (sampled)',
  smellTable(perfSmells),
  '',
  '## 4. Dead scaffolding',
  deadScaffolding.length ? deadScaffolding.map(s => `- ${s.item}: ${s.evidence}`).join('\n') : 'None found.',
  '',
  '## 5. Verdict',
  `${canonCount} of ${dimensions.length} censused dimensions have a clear canon, ${decisions.length} are contested, ${dimensions.length - canonCount - decisions.length} are silent.`,
  'Top drift areas:',
  ranked.slice(0, 5).map((r, i) => `${i + 1}. ${ICON[r.worst] || ''} ${r.name} (${r.count} examples)`).join('\n') || 'None.',
  '',
  '## 6. Decisions needed',
  decisions.length
    ? decisions.map(d => `- ⚖ ${d.name}: options ${d.options.join(' / ') || 'n/a'}. Recommendation: ${d.recommendation || 'none given'}`).join('\n')
    : 'None.',
)
const auditReport = md.join('\n')

const summary = []
if (urgent.length) summary.push(`⚠ ${urgent.length} possibly exploitable finding(s), read these first:`, ...urgent.map(s => `  - ${s.finding}${s.evidence ? ` (${s.evidence})` : ''}`), '')
summary.push(`Pattern census done: ${canonCount} dimensions with a clear canon, ${decisions.length} ⚖ decisions open, ${driftFindings} drift findings (🔴 ${counts.high} / 🟡 ${counts.medium} / 🟢 ${counts.low}).`)
if (ranked.length) summary.push('', 'Drift areas by severity:', ...ranked.map(r => `  - ${ICON[r.worst] || ''} ${r.name}: ${r.count}`))
if (decisions.length) summary.push('', 'Open decisions:', ...decisions.map(d => `  - ⚖ ${d.name}: ${d.recommendation || 'no recommendation'}`))
if (lost.length) summary.push('', `Not covered: census group ${lost.join(', ')} failed (dimensions ${lostDims.join(', ')}).`)
const report = summary.join('\n')

return {
  surfaceMap,
  dimensions,
  helpers,
  securitySmells,
  perfSmells,
  deadScaffolding,
  urgent,
  decisions: decisions.map(d => ({ dimension: d.name, options: d.options, recommendation: d.recommendation, evidence: d.evidence })),
  counts,
  auditReport,
  report,
  lost: { groups: lost, dimensions: lostDims },
}
