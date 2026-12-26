---
name: backend-api-skills
description: |
  Get a backend API into the correct shape — create it right, or audit and refactor what's there.
  Enforces route → controller → service → model with HTTP-agnostic services, reuse-before-extract, resource-scoped authorization, and a two-tier test split.
  Modes: audit (report only) · create (greenfield skeleton or one domain slice) · fix (behaviour-preserving refactor, identical-green gated).
argument-hint: "[audit | create [<domain>] | fix [<domain>|all]] [mode:checkpoint|automated]"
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

# AutoFeature — Backend API Skills

One command for the shape of a backend API. It **audits** an existing backend against the standard, **creates** new backend code that satisfies it from the first commit, or **fixes** drift with a behaviour-preserving refactor.

This command supersedes `/autofeature:api-standards`, which is now a thin alias that forwards here with the Ritchies profile pre-selected. The refactor pipeline that used to live there is `fix` mode (`steps/mode-fix.md`), generalised past the one repo it was hard-wired to.

## Iron Law for this mode

**No refactor without a green baseline, and the same suite must be green after.** The pre-existing route/integration suite is the behaviour contract; a passing→passing transition is the proof the change moved structure, not behaviour. If the baseline is red, STOP and report — the user fixes that first. Refactoring on top of failing tests destroys the only evidence you had.

## Guardrails

- **Structure only.** `fix` adds no endpoints, changes no responses, adds no capabilities. `create` adds exactly what was asked for.
- **A bug found is reported, never silently fixed inside a refactor.** Mixing a behaviour fix into a structural change makes the diff unreviewable and destroys the identical-behaviour proof — the one thing that made the refactor safe to merge.
- **Don't relocate grandfathered domain modules.** Pre-existing service code organised as domain folders keeps working where it is; import from it. Relocation is behaviour risk with no behavioural payoff.
- **Don't impose directory names.** `services/fooService.ts`, `foo/service.ts` and `domain/foo.ts` all satisfy the law. Match the repo.
- **Repo canon outranks this standard** on style, naming and helper choice. Where they genuinely conflict, surface it rather than silently picking.
- **Scope discipline.** A refactor that balloons past the agreed domains is a smell — stop and re-scope with the user.
- **Capability keys are a deploy step.** If the repo has a capability catalogue or permission registry, registering a new key in code is not enough; name the per-environment sync step in the PR body or the feature silently fails after deploy.

## Plugin files + the standard

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.

Then read, in this order:

1. **`${CLAUDE_PLUGIN_ROOT}/backend/api-standard.md`** — the layering law, the layer contracts, the violation catalogue (V1–V14), the verify gates. Authoritative.
2. **`${CLAUDE_PLUGIN_ROOT}/backend/stack-profiles.md`** — detection, layer mapping per stack, command discovery.
3. **`${CLAUDE_PLUGIN_ROOT}/backend/scaffold.md`** — only in `create` mode.
4. **`${CLAUDE_PLUGIN_ROOT}/ritchies/conventions.md`** (API section) — only when the target is a Ritchies repo. It **adds** repo-specific rules (four-pillar RBAC, `catalog:sync`, grandfathered `auth/` + `chat/`); it does not replace the standard.
5. **`<repo>/.autofeature/patterns.md`** if present — the repo's own canon **outranks** the standard on style, naming and helper choice.

Do not paraphrase the standard from memory. Read the file — it changes.

This command's step files are in `${CLAUDE_SKILL_DIR}/steps/`.

## Where things stand

Collected as this command loaded, for the folder it was started in. If the target repo is a
different folder, or something has changed since, run `af-context build <folder>` again and trust
that instead.

```!
af-context build 2>/dev/null || echo "(af-context did not run. Collect these facts in the first step.)"
```

## Step 0: Target + profile

Resolve the target repo (argument path, else cwd, else a sibling that looks like a backend). Then run the detection block from `stack-profiles.md` and **state the profile back to the user in one line** before doing anything else.

The detected stack, changed files and checkpoints are already under "Where things stand" above. Run the detection block from `stack-profiles.md` only if that block is missing or out of date.

If detection is ambiguous — two frameworks, no recognisable data layer, no test runner — STOP and ask. A wrong profile produces confidently wrong code in every file it touches.

Then discover the four gate commands (`typecheck`, `test`, `build`, `lint`) from `scripts` + the CI workflow. CI wins where they disagree; it is what actually blocks a merge.

## Step 1: Dispatch

Parse the first token:

| Arg | Mode | Behaviour |
|-----|------|-----------|
| `audit`, or none | **audit** | Steps 2–3. Report only. Writes nothing. |
| `create` | **create** | Greenfield skeleton (no app entrypoint found) or domain slice. |
| `create <domain>` | **create** | One domain slice into the existing backend. |
| `fix` / `fix <domain>` / `fix all` | **fix** | Behaviour-preserving refactor of drift. |

With no argument, run the audit, then go on or ask as `${CLAUDE_PLUGIN_ROOT}/orchestrator/decisions.md` section 3 says. The mode is the one the request names, else `mode:` in the owner file, else **checkpoint** (pause after each domain's verify). `mode:automated` runs straight through.

## Steps

Read a step's file when that step starts, not before, and follow it to its end before opening the
next. After the conversation has been summarised, re-read the file for the step you are on before
doing anything else.

**`--steps`.** If the arguments are exactly `--steps`, print the table below and stop. Read nothing
else and run nothing.

| Step | What it does | File |
|------|--------------|------|
| 0 | Target and profile: resolve the repo, detect the stack, find the gate commands | (this file) |
| 1 | Dispatch: pick the mode | (this file) |
| 2-3 | Audit mode: baseline, then scan and ranked report. Writes nothing. | `steps/mode-audit.md`, read only in audit mode |
| 4-6 | Create mode: blueprint, reuse pass, generate. **Writes code.** | `steps/mode-create.md`, read only in create mode |
| 7-10 | Fix mode: scope, shared-helper extraction, per-domain refactor, identical-green verify. **Writes code.** | `steps/mode-fix.md`, read only in fix mode |
| 11 | Review and ship, all modes. **Pushes and opens a pull request.** | (this file) |

# ALL MODES

## Step 11: Review + ship

Run the base pre-ship review (parallel review fan-out + the `simplify` skill — for `fix` mode its reuse/dead-code lens is especially apt). If `.autofeature/patterns.md` exists, run `/autofeature:patterns check` on the diff.

Ship per Step 10 of the autofeature pipeline (`skills/autofeature/steps/10-ship.md`): a branch (`refactor/backend-api-<domain-or-all>` for fix, `feat/backend-<domain>` for create) off the default branch, one commit per domain, and a PR body listing the domains touched, the services reused or extracted, and the before/after gate results. Then ask about the release as Step 10.7 of the pipeline does (`skills/autofeature/steps/10-7-release.md`). Save a checkpoint in `.autofeature/checkpoints/`.
