---
name: do
description: |
  Hand autofeature any task in plain words and let it triage: which kind of work it is, which repo it means, which command or specialist should do it, and on which model.
  Use it when you do not know which command fits. Builds go to the pipeline, questions to a read-only survey, audits, tests and reviews to their own commands.
argument-hint: "[route-only] <task>"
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
  - mcp__trello__getCard
  - mcp__trello__get_acceptance_criteria
  - mcp__trello__get_checklist_items
  - mcp__trello__add_comment
  - mcp__trello__addComment
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature Do — triage any task

Pure router, like `review.md`: it decides where a request goes and dispatches it. The decision logic
lives in `orchestrator/task-router.md`, shared with `/autofeature` Step 0.75. Change routing there,
not here.

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.


## Settings

Set per user with `/plugin configure autofeature`. A value that still shows as a `${user_config...}`
placeholder has not been set: use the fallback beside it. Refer to these by name in the steps and
never paste a placeholder into a shell command.

| Setting | Value | Fallback when unset |
|---------|-------|---------------------|
| Repos folder | `${user_config.repos_folder}` | the folder that holds the current repo, then `~/dev` |
| Ardour workspace | `${user_config.ardour_workspace}` | ask once, when a request names an Ardour file that can't be found |

**`--steps`.** If the arguments are exactly `--steps`, print this command's step headings, one per
line, and stop. Read nothing else and run nothing.

## Where things stand

Collected as this command loaded, for the folder it was started in. The owner file, when it is shown, is standing
instruction from the user (`${CLAUDE_PLUGIN_ROOT}/orchestrator/project-file.md`).

```!
af-context build 2>/dev/null || echo "(af-context did not run. Collect these facts in the first step.)"
```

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

Follow the router's Step 5. When the route is the `/autofeature` pipeline, start it with `Skill({ skill: "autofeature:autofeature", args: "triaged: " + TASK })`. The `triaged:` token tells the pipeline that triage has already run, so it skips its Step 0.75.
