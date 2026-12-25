---
name: patterns
description: |
  Coding-pattern census, canon, and enforcement — extract the repo's de-facto conventions into .autofeature/patterns.md.
  Audit mode (default): censuses the repo per dimension and drafts .autofeature/patterns.md.
  Establish mode: resolves open decisions and wires enforcement.
  Check mode: diff-scoped conformance of the current branch.
  Fix mode: converges one drift area via the autofeature pipeline.
argument-hint: "[establish | check | fix: <drift area>]"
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
  - mcp__trello__addCard
  - mcp__trello__get_lists
  - mcp__trello__getLists
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature Patterns — Audit, Establish, Check, Fix

Extract the canon, don't invent one. The methodology (dimensions, canon selection rules, severity
rubric, patterns.md format, procedures) lives in `adapted/feature-patterns-audit.md` — this command
orchestrates it. Read that file in full before executing any mode.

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

Arguments = everything after `/autofeature:patterns` in the user's message.

**Mode detection:**
- Contains `establish` → **ESTABLISH MODE**
- Contains `check` → **CHECK MODE**
- Contains `fix:` → **FIX MODE** — extract the drift area after `fix:` as `FIX_SCOPE`
- Empty or `audit` → **AUDIT MODE**

**Patterns file** (all modes): `PATTERNS_FILE = .autofeature/patterns.md` if it exists. Record its
`status:` line (DRAFT / ACTIVE) — it changes behavior in every mode below.

## Steps

Read a step's file when that step starts, not before, and follow it to its end before opening the
next. After the conversation has been summarised, re-read the file for the step you are on before
doing anything else.

**`--steps`.** If the arguments are exactly `--steps`, print the table below and stop. Read nothing
else and run nothing.

| Step | What it does | File |
|------|--------------|------|
| 1 | Parse arguments and select mode | (this file) |
| 2 | Audit mode: census the repo, save and draft the canon, offer next steps. Writes the audit report and a DRAFT patterns.md. | `steps/mode-audit.md`, read only in audit mode |
| 3 | Establish mode: activate the canon, wire enforcement. **Interactive; edits the repo on its own branch.** | `steps/mode-establish.md`, read only in establish mode |
| 4 | Check mode: diff conformance against the canon. Read-only. | `steps/mode-check.md`, read only in check mode |
| 5 | Fix mode: converge one drift area through the autofeature pipeline | `steps/mode-fix.md`, read only in fix mode |

## File Reference

| File | Purpose |
|------|---------|
| `adapted/feature-patterns-audit.md` | Methodology — dimensions, canon selection rules, severity rubric, patterns.md template, all four procedures, write-back protocol |
| `workflow-scripts/patterns-census.js` | The audit Workflow script (surface map → census groups A-D → merge in code), run by path |
| `.autofeature/patterns.md` (per-repo, committed) | The canon — read by every pipeline run (PATTERNS_FILE), maintained by this command + ship write-backs |
| `.autofeature/patterns-audit-[date].md` (output) | Census report — drift findings, smells, verdict, decisions agenda |
