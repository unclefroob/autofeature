---
name: patterns
description: |
  Coding-pattern census, canon, and enforcement — extract the repo's de-facto conventions into .autofeature/patterns.md and keep code converged on them.
  Audit mode (default): censuses the repo per dimension (layering, validation, auth/scoping, errors, data access, dates, logging, naming, tests), names each variant + the dominant one, flags drift with file:line evidence, and drafts .autofeature/patterns.md (canonical forms, banned variants, canonical-helper registry).
  Establish mode: resolves the open ⚖ decisions with you, finalizes patterns.md to ACTIVE, and wires enforcement (eslint ratchet rules, husky pre-push, local pre-ship check, dead-scaffolding removal).
  Check mode: diff-scoped conformance of the current branch against patterns.md — also runs inside every /autofeature pre-ship review.
  Fix mode: converges one drift area via the autofeature pipeline (never edits inline).
  The main pipeline reads patterns.md in every run: specialists get it as PATTERNS_FILE (canon overrides repo sampling), and ship write-backs keep it current.
  Invoke as:
    /autofeature:patterns                     → audit current repo, draft the canon
    /autofeature:patterns establish           → resolve decisions, activate canon, wire enforcement
    /autofeature:patterns check               → check current branch diff against the canon
    /autofeature:patterns fix: <drift area>   → converge one drift area (hands off to /autofeature)
model: sonnet
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Grep
  - Glob
  - AskUserQuestion
  - Agent
  - Workflow
  - Skill
  - mcp__trello__add_card_to_list
  - mcp__trello__get_lists
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the request says `model: fable`. If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature Patterns — Audit, Establish, Check, Fix

Extract the canon, don't invent one. The methodology (dimensions, canon selection rules, severity
rubric, patterns.md format, procedures) lives in `adapted/feature-patterns-audit.md` — this command
orchestrates it. Read that file in full before executing any mode.

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.


---

## Step 1: Parse Arguments and Select Mode

Arguments = everything after `/autofeature:patterns` in the user's message.

**Mode detection:**
- Contains `establish` → **ESTABLISH MODE**
- Contains `check` → **CHECK MODE**
- Contains `fix:` → **FIX MODE** — extract the drift area after `fix:` as `FIX_SCOPE`
- Empty or `audit` → **AUDIT MODE**

**Patterns file** (all modes): `PATTERNS_FILE = .autofeature/patterns.md` if it exists. Record its
`status:` line (DRAFT / ACTIVE) — it changes behavior in every mode below.

---

## Step 2 (AUDIT MODE): Census the Repo

### 2a. Run the census workflow

The surface map, the four census groups and the merge all run inside a shipped script, so the
census agents' raw answers never enter this conversation. Call it by path. Pass `args` as a JSON
object, not a string:

```
Workflow({
  scriptPath: "${CLAUDE_PLUGIN_ROOT}/workflow-scripts/patterns-census.js",
  args: {
    repo:           "<pwd>",
    methodology:    "${CLAUDE_PLUGIN_ROOT}/adapted/feature-patterns-audit.md",
    patternsFile:   "<PATTERNS_FILE or ''>",
    patternsStatus: "DRAFT" | "ACTIVE" | "",
    focus:          "",          // a drift area name to census only that (fix mode), else ''
    date:           "<today, YYYY-MM-DD>"
  }
})
```

What the script does: one Sonnet agent builds the surface map (methodology "Audit procedure" step 1,
including the era spread), then the four census groups run in parallel on Sonnet (A: structure,
handlers, naming, tests · B: validation, auth-scoping, security smells, canonical-helper hunt · C:
errors, logging, dead scaffolding · D: data access, dates, performance smells). Each group samples at
least 12 files across eras and applies the **canon selection rules** per dimension (Canonical,
`⚖ PROPOSED` with options and a recommendation, or Silent). The merge runs in code: one entry per
dimension, variants and drift examples deduplicated by `file:line` with the worst severity kept,
helpers and smells deduplicated, and a contested call outranks a clean one.

Bounds: the fan-out is fixed at four groups. A group that fails is listed in `lost` with the
dimensions it owned, and the report says they are not covered. The audit report shows at most 6
drift examples per dimension and says how many more the result holds.

It returns `surfaceMap`, `dimensions`, `helpers`, `securitySmells`, `perfSmells`,
`deadScaffolding`, `urgent` (🔴 security smells), `decisions` (the `⚖ PROPOSED` list), `counts`,
`auditReport` (the full report in the methodology's format), `report` (a short summary) and `lost`.

### 2b. Save, draft, report

1. If `urgent` is not empty, show it to the user **now**, first, above the pattern summary. Don't
   bury a live auth hole under style findings. Recommend `security-review` for depth; this audit
   samples, it does not prove absence. (`report` already leads with it.)
2. Write `auditReport` as it is to `.autofeature/patterns-audit-[YYYY-MM-DD].md`. Set `AUDIT_PATH`.
3. Patterns file, drafted from the returned `dimensions`, `helpers` and `decisions`:
   - No `PATTERNS_FILE`, or status DRAFT → write/rewrite `.autofeature/patterns.md` as
     `status: DRAFT` per the template (≤150 lines; repo-specific decisions only).
   - Status ACTIVE → leave it untouched; append the proposed changes to the audit report under a
     `## Proposed amendments` section instead.

Show the user `report` (drift areas ranked by severity with counts, the `⚖ PROPOSED` decisions) and
the two artifact paths.

### 2c. Offer next steps

The `report` already contains this lead-in, so do not print it twice:

```
Pattern census done: [N] dimensions with a clear canon, [M] ⚖ decisions open, [K] drift findings (🔴 [a] / 🟡 [b] / 🟢 [c]).
```

Then ask with `AskUserQuestion`, not a typed menu: a typed menu ends the turn and hands the run to the session's model. One question, four choices:

- **Establish now** (recommended): resolve the ⚖ decisions and activate the canon.
- **Converge a drift area**: pick one area to fix via `/autofeature`.
- **Create a Trello card**: file this work as a card.
- **Audit only**: stop here.

**Establish now** → proceed to Step 3. **Converge a drift area** → show drift areas; user picks; proceed to Step 5 with it as
`FIX_SCOPE`. **Create a Trello card** → `mcp__trello__get_lists`, ask which list, card titled
`Patterns establish — [repo]` with the decisions list + `AUDIT_PATH`. Exit. **Audit only** → print paths, exit.

---

## Step 3 (ESTABLISH MODE): Activate the Canon + Wire Enforcement

Establish is **always interactive** — never run it from inside a pipeline.

1. **Preconditions:** a DRAFT `patterns.md` + audit report exist. Missing → run Step 2 first, then
   continue. Already ACTIVE → confirm the user wants to re-open it (re-establish), else exit.
2. **Resolve decisions:** one batched AskUserQuestion covering every `⚖ PROPOSED` entry — each
   option list led by the audit's recommendation. No decision may be resolved silently.
3. **Finalize:** apply the decisions to `patterns.md`, set `status: ACTIVE`, date the Decisions log.
4. **Enforcement menu** (per methodology; ask once which items to apply, default = ratchet + husky):
   - eslint `no-restricted-*` rules for expressible Banned variants (messages point at patterns.md)
   - husky pre-push: lint + typecheck
   - local check before shipping — run `/autofeature:patterns check` before each ship (the pipeline
     already runs it in its pre-ship review). Do not add a CI workflow or GitHub Actions: the repo
     owner runs checks locally and does not want CI.
   - dead-scaffolding removal — one commit each, fresh zero-usage grep evidence in the commit body
   - doc pointer from the repo's architecture/CLAUDE doc to patterns.md
5. **Branch + commits:** work on `patterns/establish-[YYYY-MM-DD]`, bisectable commits
   (canon file → ratchet → hooks → deletions). Run the repo's lint + typecheck + test commands once
   each, with a time limit, into a log under `.autofeature/logs/` (follow
   `${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md` section 1); paste the real end of each log. Present the diff summary. Push / PR only if the user says so.

---

## Step 4 (CHECK MODE): Diff Conformance

Requires `PATTERNS_FILE` — if absent, say so and suggest running the audit; exit cleanly (the
pipeline treats "no patterns file" as a silent skip, not an error).

Spawn one agent (read-only):

```
Agent({
  run_in_background: false,
  description: "Patterns check — branch diff",
  subagent_type: "general-purpose",
  model: "sonnet",   // orchestrator/model-tiers.md
  prompt: "Read [PATTERNS_FILE] and the 'Check procedure' in
  ${CLAUDE_PLUGIN_ROOT}/adapted/feature-patterns-audit.md.
  Repo: [pwd]. Scope: files changed vs the base branch (the `base:` line of `af-detect --online`,
  written out in the same Bash call as the diff; fall back to staged changes).

  Check ONLY the changed files, ONLY against: Canonical/Banned entries for the dimensions each
  file touches, the canonical-helper registry (did the diff re-derive a registered question?),
  and the auth-coverage invariant for any new/changed route.

  Return `Patterns check: CONFORMS` or a violations list — file:line · canon rule · fix — with
  🔴/🟡/🟢 severity, plus ⚖ areas the diff touches (informational). No edits. Under 600 words."
})
```

Report the result. DRAFT canon → prefix findings with `(advisory — canon is DRAFT)`. When invoked
from the pipeline (Step 9), findings join the Fix-First triage queue; standalone, offer
`/autofeature:patterns fix: <area>` for anything systemic.

---

## Step 5 (FIX MODE): Converge One Drift Area

Convergence is code-semantics work — hand it to the pipeline, never edit inline here.

1. If `FIX_SCOPE` names a drift area from a prior audit, pull its canon entry + file list from
   `AUDIT_PATH`; otherwise run the Step 2 census workflow with `focus: "<FIX_SCOPE>"` first.
2. Compose the feature request:
   `[skip-product-review] Pattern convergence: migrate [drift area] to the canonical form in
   .autofeature/patterns.md ([canon entry]). Files: [list from audit]. No behavior changes;
   tests must stay green.`
3. `Skill({ skill: "autofeature:autofeature", args: "[composed request]" })`
4. One drift area per run — convergence PRs must stay reviewable.

---

## File Reference

| File | Purpose |
|------|---------|
| `adapted/feature-patterns-audit.md` | Methodology — dimensions, canon selection rules, severity rubric, patterns.md template, all four procedures, write-back protocol |
| `workflow-scripts/patterns-census.js` | The audit Workflow script (surface map → census groups A-D → merge in code), run by path |
| `.autofeature/patterns.md` (per-repo, committed) | The canon — read by every pipeline run (PATTERNS_FILE), maintained by this command + ship write-backs |
| `.autofeature/patterns-audit-[date].md` (output) | Census report — drift findings, smells, verdict, decisions agenda |
