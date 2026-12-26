---
name: ritchies
description: |
  Build a feature across the Ritchies employee-portal platform (API + web + iOS + Android) from a single prompt. Use it for any Ritchies feature: a wrapper over the standard autofeature pipeline that hard-wires the four repos, scaffolds the API first as the contract source of truth, then fans out only the clients you pick. iOS is deliberately NOT merged to main on ship.
argument-hint: "[mode:checkpoint|automated] <feature description>"
model: opus
disable-model-invocation: true
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Grep
  - Glob
  - AskUserQuestion
  - WebSearch
  - Agent
  - SendMessage
  - ListAgents
  - Workflow
  - Skill
  - TaskCreate
  - TaskUpdate
  - Monitor
  - TaskStop
  - PushNotification
  - mcp__trello__get_card
  - mcp__trello__getCard
  - mcp__trello__get_acceptance_criteria
  - mcp__trello__get_checklist_items
  - mcp__trello__add_comment
  - mcp__trello__addComment
  - mcp__trello__getLists
  - mcp__trello__moveCard
  - mcp__chrome-devtools__new_page
  - mcp__chrome-devtools__navigate_page
  - mcp__chrome-devtools__emulate
  - mcp__chrome-devtools__evaluate_script
  - mcp__chrome-devtools__take_screenshot
  - mcp__chrome-devtools__take_snapshot
  - mcp__chrome-devtools__click
  - mcp__chrome-devtools__list_pages
  - mcp__chrome-devtools__close_page
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature — Ritchies Platform Orchestrator

This runs the **standard autofeature pipeline** (`${CLAUDE_PLUGIN_ROOT}/skills/autofeature/SKILL.md`) with Ritchies-specific overrides. **Read `${CLAUDE_PLUGIN_ROOT}/skills/autofeature/SKILL.md` and follow it end to end**, applying the overrides in this file at the steps named below. Everything not overridden here (Builder Principles, Model Efficiency / model tiers, resume, interrogation, scope-gate, review, ship, test-manifest) behaves exactly as in the base command.

Its step files are in `${CLAUDE_PLUGIN_ROOT}/skills/autofeature/steps/`. Read each as that step starts. An unfilled `CLAUDE_SKILL_DIR` placeholder in those files means that folder.

Only the user starts this command, by typing it. If you were not started by a typed `/autofeature:ritchies`, stop and tell the user the line to type.

## Ritchies context — load first

Before Step 2, **read `${CLAUDE_PLUGIN_ROOT}/ritchies/conventions.md` in full** and treat it as authoritative for every architect prompt below. Key facts it establishes:
- The platform is an **internal employee portal** (not a storefront). Domain today: auth/RBAC, announcements, chat, capability-gated dashboard.
- Auth is **8-digit employee number** + JWT access/refresh with single-flight 401 refresh. API base `https://ritchies-platform-api-dev.azurewebsites.net`, endpoints `/api/<domain>`, plain-JSON responses, `{ "error": … }` errors.
- Authorization = **four-pillar scoped RBAC**; **capabilities are the authority**, the 1-7 level is a preset/label. Clients gate on `GET /api/me/permissions`.
- **Announcements is the reference feature** in every repo — architects mirror its shape.

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.


**Each Bash call is a fresh shell.** A variable set in one call is gone in the next; only the working directory carries over.

This command's step files are in `${CLAUDE_SKILL_DIR}/steps/`.

## Where things stand

Collected as this command loaded, for the folder it was started in. If the target repo is a
different folder, or something has changed since, run `af-context ritchies <folder>` again and trust
that instead.

```!
af-context ritchies 2>/dev/null || echo "(af-context did not run. Collect these facts in the first step.)"
```

## Settings

Set per user with `/plugin configure autofeature`. A value that still shows as a `${user_config...}`
placeholder has not been set: use the fallback beside it. Refer to these by name in the steps and
never paste a placeholder into a shell command.

| Setting | Value | Fallback when unset |
|---------|-------|---------------------|
| Default mode | `${user_config.default_mode}` | the owner file's `mode:`, else ask, as Step 1 of the pipeline says |
| Repos folder | `${user_config.repos_folder}` | the folder that holds the current repo, then `~/dev` |
| Mac session name | `${user_config.mac_session_name}` | pick by machine name, as Step 2 of `/autofeature:ritchies-ios-test` says |
| JDK 17 path | `${user_config.jdk_path}` | the path in `ritchies/conventions.md` |
| Ardour workspace | `${user_config.ardour_workspace}` | ask once, when a request names an Ardour handoff that can't be found |

## Steps

Read a step's file when that step starts, not before, and follow it to its end before opening the
next. After the conversation has been summarised, re-read the file for the step you are on before
doing anything else.

**`--steps`.** If the arguments are exactly `--steps`, print the table below and stop. Read nothing
else and run nothing.

This table lists only the steps this command adds or overrides. Every step not listed runs from the
pipeline's own step file in `${CLAUDE_PLUGIN_ROOT}/skills/autofeature/steps/`, unchanged.

| Step | What it does | Pipeline step it adds to or replaces | File |
|------|--------------|--------------------------------------|------|
| 1.5 | New: design ingestion, run before interrogation | adds before Step 2 (`steps/02-interrogation.md`) | `steps/01-5-design-ingest.md` |
| 1.6 | New: design fit. Checks the design against the app as it is, sorts every element, stops on conflicts in both modes, writes the stakeholder questions | adds after 1.5, before Step 2 | `steps/01-6-design-fit.md` |
| 4 | Override: cross-repo detection, hard-wired; which API owns the feature | replaces Step 4 (`steps/04-cross-repo.md`) | `steps/04-cross-repo.md` |
| 5b | Override: which architects, API first, contract freeze, client picker | replaces Step 5b inside Step 5 (`steps/05-planning.md`) | `steps/05-architects.md` |
| 6 | Override: branches. **Merging to `main` deploys the API and web; on iOS it starts an App Store Connect build, so iOS is never merged on ship.** | replaces Step 6 (`steps/06-branches.md`) and governs the merges in Step 10 (`steps/10-ship.md`) | `steps/06-branches.md` |
| 7b | Override: implementation, per architect, parallel | replaces Step 7b inside Step 7 (`steps/07-implementation.md`) | `steps/07-implementation.md` |
| 8 | Override: verification, honest, per repo. Drive the feature first. | replaces Step 8 (`steps/08-verification.md`) | `steps/08-verification.md` |
| 10.6 | New: design parity, only if a design was ingested. **Runs inside Step 8, before review and ship,** and the run is not ready until it is clean | adds to Step 8f (`steps/08-verification.md`) | `steps/10-6-design-parity.md` |

## Everything else

A request that names an Ardour handoff is loaded by the pipeline's Step 0.6
(`${CLAUDE_PLUGIN_ROOT}/skills/autofeature/steps/00-6-ardour.md`) before Step 1.5. Ardour's notes on
how the Ritchies apps work are newer than `ritchies/conventions.md` in places. Where the pack's
"Rules that always apply" and that file differ, section 2e of `${CLAUDE_PLUGIN_ROOT}/orchestrator/ardour-pack.md`
says which one to follow.

When Step 1.6 ran, Step 2 copies the Flow Map's `## Agreed build` into the Feature Brief under `## Design fit` and does not ask again about anything decided there; the Step 4.5 product review, the planner and the contract broker read it from the Brief.

Interrogation, scope-gate, product-review, planning, review fan-out (+ `security-review` on triggers, `simplify` after fixes), ship, PR bodies, and the test-manifest all run per the autofeature pipeline (`${CLAUDE_PLUGIN_ROOT}/skills/autofeature/SKILL.md` and its step files). Design docs and checkpoints go in each touched repo's `.autofeature/designs/<slug>-<date>.md` and `.autofeature/checkpoints/`.

## Brand

The **friendliest-team badge already contains the RITCHIES wordmark inside its artwork**, so the two never share a surface — if a screen adopts the badge, the wordmark comes off that screen. It is a black disc (reads as a hole on brand blue) and its script stops resolving below ~56px. It stays a culture asset: sign-in heroes and splashes, full-bleed alpha, never clipped round or given a ring/backing.

For any UI surface, defer to the `ritchies-design` skill (`~/.claude/skills/ritchies-design/`) and reuse its tokens/primitives; the corporate style guide V15 is the final authority and every client is on `#0039A6` now. Follow `ritchies/conventions.md`'s Brand standard and UX state standard sections: sourced accents with computed foregrounds, wordmark/R-mark/badge used in their proper places, SOON treatment for unwired tiles, no invented counts, loading/failed/empty always distinguishable with a visible retry.
