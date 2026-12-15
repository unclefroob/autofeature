export const meta = {
  name: 'copy-audit',
  description: 'Copy audit: map where user-facing copy lives, audit each surface bucket for AI tells in parallel, merge and dedupe the findings in code',
  whenToUse: 'Started by /autofeature:copy (audit mode, or fix mode with no prior audit) with args { repo, methodology, scanPath, voiceFile, project, date }',
  phases: [
    { title: 'Discover', detail: 'map the files that hold user-facing copy', model: 'sonnet' },
    { title: 'Audit', detail: 'one auditor per surface bucket, in parallel', model: 'sonnet' },
    { title: 'Merge', detail: 'dedupe identical strings, count, build the report' },
  ],
}

// Inputs. args arrives as an object; a JSON string is accepted too.
//   repo        (required) repo root
//   methodology (required) absolute path to adapted/feature-copy-audit.md (agents read it)
//   scanPath    (optional) file or folder to limit the audit to
//   voiceFile   (optional) path to the project's voice file
//   project     (optional) project name for the report header
//   date        (optional) YYYY-MM-DD for the report header (scripts cannot read the clock)
// Returns { findings, exempt, counts, buckets, auditReport, report, dropped, lost }.
// `auditReport` is the full markdown for .autofeature/copy-audit-[date].md; `report` is the short
// summary to show the user. Each finding carries `bucket`, so the rewrite fan-out can group by it.
let A = args || {}
if (typeof A === 'string') {
  try { A = JSON.parse(A) } catch (e) { throw new Error('copy-audit: args must be a JSON object with the fields listed above, not plain text.') }
}
const clean = v => {
  const s = v == null ? '' : String(v).trim()
  return (s.toLowerCase() === 'undefined' || s.toLowerCase() === 'null') ? '' : s
}
const REPO = clean(A.repo)
const METHOD = clean(A.methodology)
const SCAN_PATH = clean(A.scanPath)
const VOICE = clean(A.voiceFile)
const DATE = clean(A.date)
if (!REPO) throw new Error('copy-audit: args.repo is required (the repo root, usually the current directory).')
if (!METHOD) throw new Error('copy-audit: args.methodology is required (the absolute path to adapted/feature-copy-audit.md in the plugin).')
const PROJECT = clean(A.project) || REPO.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || REPO

const MAX_BUCKETS = 4            // auditors spawned at most
const MAX_FILES_PER_BUCKET = 40  // files one auditor is handed at most
const SEV = { high: 0, medium: 1, low: 2 }
const ICON = { high: '🔴', medium: '🟡', low: '🟢' }
const sevRank = s => (s in SEV ? SEV[s] : 3)

// ---------- schemas ----------
const SURFACES = {
  type: 'object', required: ['buckets'],
  properties: {
    buckets: { type: 'array', items: { type: 'object', required: ['name', 'files'],
      properties: {
        name: { type: 'string', enum: ['marketing', 'onboarding', 'transactional', 'meta', 'in-app', 'modules'] },
        files: { type: 'array', items: { type: 'object', required: ['path'],
          properties: { path: { type: 'string' }, role: { type: 'string' } } } },
      } } },
  },
}
const AUDIT = {
  type: 'object', required: ['findings'],
  properties: {
    stringsReviewed: { type: 'number' },
    findings: { type: 'array', items: { type: 'object',
      required: ['file', 'surface', 'current', 'tells', 'severity', 'rewrite'],
      properties: {
        file: { type: 'string' }, line: { type: 'number' }, surface: { type: 'string' },
        current: { type: 'string' }, tells: { type: 'array', items: { type: 'string' } },
        severity: { type: 'string', enum: ['high', 'medium', 'low'] },
        rewrite: { type: 'string' }, flagOnly: { type: 'boolean' },
      } } },
    exempt: { type: 'array', items: { type: 'object', required: ['string', 'reason'],
      properties: { string: { type: 'string' }, file: { type: 'string' }, reason: { type: 'string' } } } },
    patterns: { type: 'string' },
  },
}

// ---------- Phase 1: Discover ----------
phase('Discover')
const surfaces = await agent(
  `Read the "Where copy lives" section of ${METHOD} and run its discovery commands in ${SCAN_PATH || REPO}.

Return the files containing user-facing copy, bucketed:
1. marketing: landing/hero/pricing/about/FAQ pages, index.html
2. onboarding: first-run screens, empty states, tours
3. transactional: email/SMS/notification templates (client or API)
4. meta: <title>, meta description, og:* tags, manifests
5. in-app: components with button labels, toasts, dialogs, errors, placeholders
6. modules: copy.ts/strings.ts/content.ts, default-locale i18n JSON

Paths + one-line roles only. Each file in one bucket only. Skip tests, build output, node_modules, code comments, logs.`,
  { label: 'discover', phase: 'Discover', schema: SURFACES, model: 'sonnet', agentType: 'Explore' }
)
if (!surfaces) throw new Error('copy-audit: the Discover agent returned nothing. Run it again.')

// Group into at most MAX_BUCKETS buckets: drop empty ones, then merge the two smallest until it fits.
const seenFiles = new Set()
let groups = (surfaces.buckets || []).map(b => ({
  name: b.name,
  files: (b.files || []).filter(f => {
    const p = clean(f && f.path)
    if (!p || seenFiles.has(p)) return false
    seenFiles.add(p); return true
  }),
})).filter(g => g.files.length)
while (groups.length > MAX_BUCKETS) {
  groups.sort((a, b) => a.files.length - b.files.length)
  const [a, b] = groups
  groups = [{ name: `${a.name} + ${b.name}`, files: [...a.files, ...b.files] }, ...groups.slice(2)]
}
const droppedFiles = []
for (const g of groups) {
  if (g.files.length > MAX_FILES_PER_BUCKET) {
    droppedFiles.push(...g.files.slice(MAX_FILES_PER_BUCKET).map(f => ({ bucket: g.name, path: f.path })))
    g.files = g.files.slice(0, MAX_FILES_PER_BUCKET)
  }
}
log(`Discovered ${seenFiles.size} files with copy in ${groups.length} bucket(s)`)
if (droppedFiles.length) log(`${droppedFiles.length} file(s) over the ${MAX_FILES_PER_BUCKET}-per-bucket cap were not audited (listed in dropped.files). Re-run with scanPath to cover them.`)
if (!groups.length) {
  const report = `No user-facing copy found in ${SCAN_PATH || REPO}.`
  log(report)
  return { findings: [], exempt: [], counts: { high: 0, medium: 0, low: 0 }, buckets: [], auditReport: '', report, dropped: { files: [] }, lost: [] }
}

// ---------- Phase 2: Audit ----------
phase('Audit')
const auditResults = await parallel(groups.map(g => () =>
  agent(
    `Read ${METHOD} in full (the tell catalogue, severity rubric, and rewrite rules) and apply it to these files:
${g.files.map(f => `- ${f.path}${f.role ? ` (${f.role})` : ''}`).join('\n')}
Repo: ${REPO}
Voice file: ${VOICE || 'none, default rules apply'}

For every flagged string return: file, line, surface, the current string verbatim, which tells it trips, severity (high/medium/low per the rubric: high = 🔴, medium = 🟡, low = 🟢), and a suggested rewrite that follows the rewrite rules (read-aloud test).

Rules:
- Flag strings tripping 2+ tells, or 1 tell repeated across the surface.
- Every finding MUST include a suggested rewrite.
- Preserve interpolation tokens, i18n keys, and strings the code matches on. If a string is both displayed and compared, set flagOnly: true (do not auto-edit).
- Also return "exempt": regex hits you judged fine, with one-line reasons.
- stringsReviewed: roughly how many user-facing strings you read.
- patterns: 1–2 sentences on the dominant tics in these files.`,
    { label: `audit:${g.name}`, phase: 'Audit', schema: AUDIT, model: 'sonnet' }
  ).then(r => (r ? { bucket: g.name, ...r } : null))
))
const lost = groups.filter((g, i) => !auditResults[i]).map(g => g.name)
if (lost.length) log(`Lost ${lost.length} of ${groups.length} auditors (${lost.join(', ')}). Those buckets are not in the report.`)
const audits = auditResults.filter(Boolean)
if (!audits.length) throw new Error('copy-audit: every auditor failed. Run it again (resume keeps the discovery).')

// ---------- Phase 3: Merge (in code) ----------
phase('Merge')
const normStr = s => String(s || '').replace(/\s+/g, ' ').trim()
const merged = new Map()
for (const a of audits) {
  for (const f of a.findings || []) {
    const k = normStr(f.current).toLowerCase()
    if (!k) continue
    const loc = f.line ? `${f.file}:${f.line}` : f.file
    if (!merged.has(k)) {
      merged.set(k, {
        bucket: a.bucket, surface: f.surface, current: normStr(f.current), tells: [...(f.tells || [])],
        severity: f.severity, rewrite: f.rewrite, flagOnly: !!f.flagOnly, locations: [loc],
      })
    } else {
      const e = merged.get(k)
      if (!e.locations.includes(loc)) e.locations.push(loc)
      for (const t of f.tells || []) if (!e.tells.includes(t)) e.tells.push(t)
      if (sevRank(f.severity) < sevRank(e.severity)) e.severity = f.severity   // keep the worst
      e.flagOnly = e.flagOnly || !!f.flagOnly                                  // protected anywhere = protected
    }
  }
}
const findings = [...merged.values()].sort((a, b) =>
  sevRank(a.severity) - sevRank(b.severity) || b.locations.length - a.locations.length || b.tells.length - a.tells.length)
const counts = { high: 0, medium: 0, low: 0 }
for (const f of findings) if (f.severity in counts) counts[f.severity]++
const seenEx = new Set()
const exempt = audits.flatMap(a => a.exempt || []).filter(e => {
  const k = normStr(e.string).toLowerCase()
  if (!k || seenEx.has(k)) return false
  seenEx.add(k); return true
})
const stringsReviewed = audits.reduce((n, a) => n + (Number(a.stringsReviewed) || 0), 0)
const patternLines = audits.filter(a => a.patterns).map(a => `- ${a.bucket}: ${a.patterns}`)
log(`${findings.length} findings after dedupe (🔴 ${counts.high} · 🟡 ${counts.medium} · 🟢 ${counts.low})`)

// Full report in the format of adapted/feature-copy-audit.md "Report format".
const md = [
  `# Copy Audit — ${PROJECT}${DATE ? ` — ${DATE}` : ''}`,
  '',
  `Voice file: ${VOICE || 'none found'}`,
  `Surfaces scanned: ${audits.map(a => a.bucket).join(', ')}`,
  `Strings reviewed: ${stringsReviewed || 'n/a'} · Flagged: ${findings.length} (🔴 ${counts.high} · 🟡 ${counts.medium} · 🟢 ${counts.low})`,
]
if (lost.length) md.push(`Not audited (auditor failed): ${lost.join(', ')}`)
if (droppedFiles.length) md.push(`Not audited (over the ${MAX_FILES_PER_BUCKET}-file cap): ${droppedFiles.map(d => d.path).join(', ')}`)
for (const [sev, label] of [['high', '## 🔴 HIGH'], ['medium', '## 🟡 MEDIUM'], ['low', '## 🟢 LOW']]) {
  const items = findings.filter(f => f.severity === sev)
  if (!items.length) continue
  md.push('', label)
  for (const f of items) {
    md.push(
      `### ${f.locations.join(', ')} — ${f.surface || f.bucket}`,
      `> current: "${f.current}"`,
      `Tells: ${f.tells.join(', ') || 'n/a'}`,
      `Suggested: "${f.rewrite}"${f.flagOnly ? '  (flag-only, do not auto-edit: the code matches on this string)' : ''}`,
      '',
    )
  }
}
md.push('## Patterns across the codebase', patternLines.length ? patternLines.join('\n') : 'No repeated tics reported.', '')
md.push('## Exempt', exempt.length ? exempt.map(e => `- "${e.string}"${e.file ? ` (${e.file})` : ''}: ${e.reason}`).join('\n') : 'None.')
const auditReport = md.join('\n')

// Short summary for the conversation.
const worst = findings.slice(0, 5)
const summary = [
  `Found ${findings.length} AI-sounding strings (🔴 ${counts.high} high, 🟡 ${counts.medium} medium, 🟢 ${counts.low} low) across ${audits.length} surface bucket(s).`,
]
if (worst.length) {
  summary.push('', 'Worst offenders:')
  worst.forEach((f, i) => summary.push(`  ${i + 1}. ${ICON[f.severity] || ''} ${f.locations[0]}${f.locations.length > 1 ? ` (+${f.locations.length - 1} more)` : ''}`, `     now:  "${f.current}"`, `     try:  "${f.rewrite}"`))
}
if (patternLines.length) summary.push('', 'Patterns across the codebase:', ...patternLines.map(l => `  ${l}`))
if (lost.length || droppedFiles.length) {
  summary.push('', `Not covered: ${[lost.length ? `${lost.join(', ')} (auditor failed)` : '', droppedFiles.length ? `${droppedFiles.length} file(s) over the per-bucket cap` : ''].filter(Boolean).join('; ')}`)
}
const report = summary.join('\n')

return {
  findings,
  exempt,
  counts,
  stringsReviewed,
  buckets: audits.map(a => a.bucket),
  auditReport,
  report,
  dropped: { files: droppedFiles },
  lost,
}
