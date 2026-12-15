---
name: do
description: |
  Hand autofeature any task in plain words and let it triage — which kind of work it is, which repo it
  means, which command / skill / specialist should do it, and on which model.
  Builds go to the pipeline; questions like "have a look into the iOS app and see how the styles are"
  go to a read-only survey of that stack on Sonnet (it cannot edit or run anything); audits, tests, reviews and award work
  go to their own commands.
  Invoke as:
    /autofeature:do <task>
    /autofeature:do route-only <task>   → show the Route Card, run nothing
model: sonnet
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Grep
  - Glob
  - AskUserQuestion
  - WebSearch
  - WebFetch
  - Agent
  - Workflow
  - Skill
  - TaskCreate
  - TaskUpdate
  - Monitor
  - mcp__trello__get_card
  - mcp__trello__get_acceptance_criteria
  - mcp__trello__get_checklist_items
  - mcp__trello__add_comment
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the request says `model: fable`. If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature Do — triage any task

Pure router, like `review.md`: it decides where a request goes and dispatches it. The decision logic
lives in `orchestrator/task-router.md`, shared with `/autofeature` Step 0.75. Change routing there,
not here.

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.


## Step 1: Parse

`TASK` = everything after `/autofeature:do`. If it starts with `route-only`, set `ROUTE_ONLY` and strip
the token. If `TASK` is empty, take the task under discussion in this conversation; if there is none,
ask for it and stop.

## Step 2: Triage

Read and follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/task-router.md` with `TASK` through Step 4, and emit
the Route Card.

`ROUTE_ONLY` → stop after the card. Also list the runner-up route when intent confidence was `low`.
The card goes in your **final** message, whole. If the request also asked something (which model,
why this route), answer it under the card in that same message, not in a message of its own.

## Step 3: Dispatch

Follow the router's Step 5. When the route is the `/autofeature` pipeline, read
`${CLAUDE_PLUGIN_ROOT}/.claude/commands/autofeature.md` and start at **Step 0.5** (Trello detection) with
`FEATURE_REQUEST = TASK`, skipping Step 0.75 — triage has already run.
