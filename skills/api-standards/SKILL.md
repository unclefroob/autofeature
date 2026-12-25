---
name: api-standards
description: |
  Alias, superseded by /autofeature:backend-api-skills. Forwards there for the backend you are in, whatever its stack. With no argument it audits, then fixes or asks (the behaviour-preserving route → controller → service → model refactor this command used to own).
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

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature — API Standards (alias)

This command has been **superseded by `/autofeature:backend-api-skills`**, which does what this did and also creates new backend code to the same standard, on any detected stack rather than only Node + Express + Mongoose.

**`--steps`.** If the arguments are exactly `--steps`, print the one heading this command has, "What to
do", and stop. Read nothing else and run nothing.

## What to do

Work out the three things below, then start `/autofeature:backend-api-skills` with the Skill tool, `Skill({ skill: "autofeature:backend-api-skills", args: <the mapped arguments> })`, and apply the defaults as it runs. Only if the Skill tool is not available, read `${CLAUDE_PLUGIN_ROOT}/skills/backend-api-skills/SKILL.md` and run it (its step files are in the `steps/` folder beside it), with these defaults applied:

1. **Target:** the repo the user is in, or the one the conversation is about. Only when that is not a backend, look beside it (`af-detect --field siblings`) for the product's API. Do not switch to another product's API because it happens to be in the same folder.

2. **Profile:** the one `/autofeature:backend-api-skills` detects. Only when the target is `ritchies-platform-api`, also read `${CLAUDE_PLUGIN_ROOT}/ritchies/conventions.md` (API section) **in addition to** `backend/api-standard.md`: it adds that repo's own rules (four-pillar RBAC via `auth/resolver`, `auth/audit` on admin mutations, `catalog:sync` as a deploy step, `auth/` + `chat/` grandfathered as domain modules, CI gating on typecheck + jest + build). Those rules are wrong for every other repo.

3. **Argument mapping** — this command's old grammar, translated:

   | Typed here | Runs there |
   |------------|------------|
   | `audit` | `audit` |
   | `<domain>` | `fix <domain>` |
   | `all` | `fix all` |
   | *(nothing)* | nothing: audit, then fix or ask, as that command decides |
   | `mode:checkpoint` / `mode:automated` | passed through unchanged |

Mention the supersession once, in a single line, then get on with the work. Do not make the user re-invoke anything.
