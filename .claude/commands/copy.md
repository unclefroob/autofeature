---
name: copy
description: |
  Copy audit and rewrite — make user-facing copy read human, not generated.
  Audit mode (default): scans marketing pages, in-app strings, emails/SMS, and meta tags for AI tells (staccato fragments, dash/colon/semicolon tics, punchline rhythm, marketing-bot vocabulary), produces prioritised findings with suggested rewrites.
  Fix mode: applies the rewrites in place — string edits only, never code semantics.
  Write mode: drafts new copy in the project's voice (reads .autofeature/voice.md when present).
  Invoke as:
    /autofeature:copy                          → audit current repo's user-facing copy
    /autofeature:copy path: src/pages/Landing.tsx → audit one file/directory
    /autofeature:copy fix                      → audit, then apply the rewrites
    /autofeature:copy fix: <scope>             → fix a specific surface/finding
    /autofeature:copy write: <what>            → draft new copy (e.g. "hero copy for pricing page")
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
  - mcp__trello__add_card_to_list
  - mcp__trello__get_lists
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the request says `model: fable`. If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature Copy — Audit, Fix, Write

De-AI the copy. The methodology (tell catalogue, severity rubric, rewrite rules) lives in
`adapted/feature-copy-audit.md` — this command orchestrates it.

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.


---

## Step 1: Parse Arguments and Select Mode

Arguments = everything after `/autofeature:copy` in the user's message.

**Mode detection:**
- Contains `write:` → **WRITE MODE** — extract the brief after `write:` as `WRITE_REQUEST`
- Contains `fix:` → **FIX MODE** — extract scope after `fix:` as `FIX_SCOPE` (a path, a surface name, or a prior audit path)
- Equals/contains bare `fix` → **AUDIT MODE** with `AUTO_FIX=true` (audit, then apply without re-asking which mode)
- Contains `path:` → extract as `SCAN_PATH`, proceed to **AUDIT MODE** scoped to it
- Empty or `audit` → **AUDIT MODE**, whole repo

**Voice file** (all modes): check in order `.autofeature/voice.md`, `VOICE.md`, `docs/voice.md`,
`docs/tone-of-voice.md`. If found, set `VOICE_FILE` and pass its path into every agent prompt below.

---

## Step 2 (AUDIT MODE): Run the Copy Audit

### 2a. Run the audit workflow

Surface discovery, the per-bucket auditors and the merge all run inside a shipped script, so the
auditors' raw answers never enter this conversation. Call it by path. Pass `args` as a JSON object,
not a string:

```
Workflow({
  scriptPath: "${CLAUDE_PLUGIN_ROOT}/workflow-scripts/copy-audit.js",
  args: {
    repo:        "<pwd>",
    methodology: "${CLAUDE_PLUGIN_ROOT}/adapted/feature-copy-audit.md",
    scanPath:    "<SCAN_PATH or ''>",
    voiceFile:   "<VOICE_FILE or ''>",
    project:     "<project name>",
    date:        "<today, YYYY-MM-DD>"
  }
})
```

What the script does: one Sonnet agent maps where copy lives (the methodology's "Where copy lives"
section), the files are grouped into at most 4 surface buckets, one Sonnet auditor per bucket
applies the tell catalogue, severity rubric and rewrite rules, and the merge runs in code: identical
strings are deduplicated into one finding with every location listed, the worst severity wins, and a
string the code matches on anywhere stays `flagOnly`.

Bounds: at most 4 auditors and 40 files per auditor. Files over the cap are not audited; they are
listed in `dropped.files` and in the report, so re-run with `path:` to cover them. A bucket whose
auditor failed is listed in `lost`.

It returns `findings` (each with `bucket`, `surface`, `locations`, `current`, `tells`, `severity`
high/medium/low, `rewrite`, `flagOnly`), `exempt`, `counts`, `buckets`, `auditReport` (the full
report in the methodology's format), `report` (a short summary), `dropped` and `lost`.

### 2b. Save and show

Write `auditReport` as it is to `.autofeature/copy-audit-[YYYY-MM-DD].md` and set
`COPY_AUDIT_PATH`. Print `report` to the user: counts by severity, the worst offenders with current
→ suggested side by side, and the patterns across the codebase.

### 2c. Offer next steps

Skip this step if `AUTO_FIX=true` — go straight to Step 3 with `FIX_SCOPE = all 🔴 + 🟡 findings`.

The first line of `report` is already this lead-in, so do not print it twice:

```
Found [N] AI-sounding strings (🔴 [n] high, 🟡 [n] medium, 🟢 [n] low).
```

Then ask with `AskUserQuestion`, not a typed menu: a typed menu ends the turn and hands the run to the session's model. One question, four choices:

- **Rewrite high + medium now** (recommended): rewrite every 🔴 and 🟡 finding.
- **Rewrite one surface**: pick a surface from the list, then rewrite it.
- **Create a Trello card**: file this work as a card.
- **Audit only**: no changes.

**Rewrite high + medium now** → `FIX_SCOPE = all 🔴 + 🟡 findings`, proceed to Step 3.
**Rewrite one surface** → show surfaces with finding counts; user picks; proceed to Step 3.
**Create a Trello card** → call `mcp__trello__get_lists`, ask which list, create a card titled
`Copy de-AI pass — [project]` with the severity summary + `COPY_AUDIT_PATH`. Exit.
**Audit only** → print `COPY_AUDIT_PATH` and exit.

---

## Step 3 (FIX MODE): Apply the Rewrites

Copy fixes are micro-tier (string literals only) — apply directly, no autofeature pipeline.

If entered via `fix:` without a prior audit this session, first run Step 2 scoped to
`FIX_SCOPE`, then continue here.

### 3a. Branch

If the working tree is clean and on a default branch, create `copy/de-ai-[YYYY-MM-DD]`.
If the user is already on a feature branch or has uncommitted work, stay put and say so.

### 3b. Rewrite fan-out

One agent per `bucket` in the audit workflow's `findings` (in scope for `FIX_SCOPE`),
**single parallel message**:

```
Agent({
  run_in_background: false,
  description: "Copy rewrite — [bucket name]",
  subagent_type: "general-purpose",
  model: "opus",   // writing quality is the whole point — orchestrator/model-tiers.md (borderline: drop to sonnet for in-app/low-visibility buckets)
  prompt: "Read the rewrite rules in ${CLAUDE_PLUGIN_ROOT}/adapted/feature-copy-audit.md.
  Voice file: [VOICE_FILE path or 'none'].
  Apply these findings from [COPY_AUDIT_PATH]: [the bucket's findings from the workflow result, with every location + suggested rewrite].

  For each: open the file, locate the string, replace it. You may improve on the suggested
  rewrite if you can do better under the rules — but:
  - Edit string literals / JSX text nodes ONLY. Never change identifiers, keys, logic, props order, or markup structure.
  - Preserve interpolation tokens ({name}, %s, ${...}) exactly.
  - Skip anything marked 'flag-only' — list it back instead.
  - Keep button labels ≤3 words, verb-first.

  Return: list of edits made (file:line, old → new) and anything skipped with reason."
})
```

### 3c. Verify and summarize

- Re-run the punctuation/vocab grep candidates from the methodology over the edited files —
  confirm the flagged tells are gone (or consciously exempted).
- Run the project's typecheck/build if one exists (`npm run typecheck || npm run build`) —
  string edits shouldn't break it, but interpolation mistakes would.
- Show the user a diff summary (`git diff --stat` + the 5 most visible before/afters) and
  the skipped/flag-only list. Do **not** commit — leave the diff for the user to review,
  and point them at `/autofeature [skip-product-review] <…>` or their normal flow to ship.

---

## Step 4 (WRITE MODE): Draft New Copy

1. **Context**: read `VOICE_FILE` if present; skim the README and the surface the copy is
   for (the component/page named in `WRITE_REQUEST`, plus 1–2 neighbouring surfaces so the
   register matches the rest of the product). If the brief is too thin to know what the
   product/feature actually does, ask one clarifying question — concrete claims need facts.
2. **Draft**: produce 2–3 options per string, each following the rewrite rules in
   `adapted/feature-copy-audit.md` (real sentences, concrete claims, punctuation diet,
   read-aloud test). Label the register of each option (plainest / warmer / tightest).
3. **Deliver**: show options side by side. If the user picks, apply the edit (same
   constraints as Step 3b). If no voice file exists, offer to save the chosen register to
   `.autofeature/voice.md` so future audits and writes stay consistent.

---

## File Reference

| File | Purpose |
|------|---------|
| `adapted/feature-copy-audit.md` | Methodology — AI-tell catalogue, string discovery, severity rubric, rewrite rules, voice-file protocol, report format |
| `workflow-scripts/copy-audit.js` | The audit Workflow script (discover → audit per bucket → merge in code), run by path |
| `.autofeature/voice.md` (per-project, optional) | Project tone of voice — layers on top of the de-AI rules |
| `.autofeature/copy-audit-[date].md` (output) | Findings report with suggested rewrites |
