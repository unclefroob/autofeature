---
name: api-standards
description: |
  Alias, superseded by /autofeature:backend-api-skills. Forwards there with the Ritchies API profile pre-selected and, with no argument, in fix mode (the behaviour-preserving route → controller → service → model refactor this command used to own).
  Use it when an existing habit or script still calls /autofeature:api-standards.
argument-hint: "[audit | <domain> | all] [mode:checkpoint|automated]"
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
  - TaskCreate
  - TaskUpdate
  - Monitor
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the request says `model: fable`. If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature — API Standards (alias)

This command has been **superseded by `/autofeature:backend-api-skills`**, which does what this did and also creates new backend code to the same standard, on any detected stack rather than only Node + Express + Mongoose.

**`--steps`.** If the arguments are exactly `--steps`, print this command's step headings, one per
line, and stop. Read nothing else and run nothing.

## What to do

Work out the three defaults below, then start `/autofeature:backend-api-skills` with the Skill tool, `Skill({ skill: "autofeature:backend-api-skills", args: <the mapped arguments> })`, and apply the defaults as it runs. Only if the Skill tool is not available, read `${CLAUDE_PLUGIN_ROOT}/skills/backend-api-skills/SKILL.md` and run it (its step files are in the `steps/` folder beside it), with these defaults applied:

1. **Target:** prefer `ritchies-platform-api` — whether invoked from it or from a sibling directory.

   ```bash
   CWD=$(pwd); PARENT=$(dirname "$CWD")
   for c in "$CWD" "$PARENT/ritchies-platform-api" "$CWD/ritchies-platform-api"; do
     [ -f "$c/src/app.ts" ] && grep -q '"express"' "$c/package.json" 2>/dev/null && { API="$c"; break; }
   done
   [ -z "$API" ] && { echo "Run from ritchies-platform-api or its parent dir."; exit 1; }
   ```

2. **Profile:** Ritchies. Read `${CLAUDE_PLUGIN_ROOT}/ritchies/conventions.md` (API section) **in addition to** `backend/api-standard.md` — it adds the repo-specific rules (four-pillar RBAC via `auth/resolver`, `auth/audit` on admin mutations, `catalog:sync` as a deploy step, `auth/` + `chat/` grandfathered as domain modules, CI gating on typecheck + jest + build).

3. **Argument mapping** — this command's old grammar, translated:

   | Typed here | Runs there |
   |------------|------------|
   | `audit` | `audit` |
   | `<domain>` | `fix <domain>` |
   | `all` | `fix all` |
   | *(nothing)* | `audit`, then offer the fix |
   | `mode:checkpoint` / `mode:automated` | passed through unchanged |

Mention the supersession once, in a single line, then get on with the work. Do not make the user re-invoke anything.
