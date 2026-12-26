---
name: copy
description: |
  Copy audit and rewrite — make user-facing copy read human, not generated.
  Audit mode (default): scans marketing pages, in-app strings, emails/SMS, and meta tags for AI tells, produces prioritised findings.
  Fix mode: applies the rewrites in place — string edits only, never code semantics.
  Write mode: drafts new copy in the project's voice (reads .autofeature/voice.md when present).
argument-hint: "[path: <file or folder> | fix | fix: <scope> | write: <what>]"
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
  - mcp__trello__addCard
  - mcp__trello__get_lists
  - mcp__trello__getLists
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature Copy — Audit, Fix, Write

De-AI the copy. The methodology (tell catalogue, severity rubric, rewrite rules) lives in
`adapted/feature-copy-audit.md` — this command orchestrates it.

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.

This command's step files are in `${CLAUDE_SKILL_DIR}/steps/`.

## Where things stand

Collected as this command loaded, for the folder it was started in. If the target repo is a
different folder, or something has changed since, run `af-context build <folder>` again and trust
that instead.

```!
af-context build 2>/dev/null || echo "(af-context did not run. Collect these facts in the first step.)"
```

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

## Steps

Read a step's file when that step starts, not before, and follow it to its end before opening the
next. After the conversation has been summarised, re-read the file for the step you are on before
doing anything else.

**`--steps`.** If the arguments are exactly `--steps`, print the table below and stop. Read nothing
else and run nothing.

| Step | What it does | File |
|------|--------------|------|
| 1 | Parse arguments and select mode | (this file) |
| 2 | Audit mode: run the copy audit, save and show, offer next steps. Writes the audit report. | `steps/mode-audit.md`, read only in audit mode |
| 3 | Fix mode: apply the rewrites (string edits only, no commit) | `steps/mode-fix.md`, read only in fix mode |
| 4 | Write mode: draft new copy | `steps/mode-write.md`, read only in write mode |

## File Reference

| File | Purpose |
|------|---------|
| `adapted/feature-copy-audit.md` | Methodology — AI-tell catalogue, string discovery, severity rubric, rewrite rules, voice-file protocol, report format |
| `workflow-scripts/copy-audit.js` | The audit Workflow script (discover → audit per bucket → merge in code), run by path |
| `.autofeature/voice.md` (per-project, optional) | Project tone of voice — layers on top of the de-AI rules |
| `.autofeature/copy-audit-[date].md` (output) | Findings report with suggested rewrites |
