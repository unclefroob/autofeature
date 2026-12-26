---
name: fullrun
description: |
  Build an entire feature end-to-end including deploy verification against real infrastructure.
  Extends the standard autofeature pipeline with Railway and Netlify MCP integration.
  After ship: waits for preview deploys to complete, runs E2E smoke tests against real preview URLs, injects preview links into the PR body.
  Requires Railway MCP and/or Netlify MCP connected in Claude Code settings.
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
  - mcp__railway__check_railway_status
  - mcp__railway__list_projects
  - mcp__railway__list_services
  - mcp__railway__get_logs
  - mcp__railway__list_variables
  - mcp__netlify__netlify-project-services-reader
  - mcp__netlify__netlify-deploy-services-reader
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature FullRun — With Deploy Verification

## What this command does differently from `/autofeature`

Runs the **identical pipeline** as the autofeature pipeline (`skills/autofeature/SKILL.md`) with three additions:

1. **Step 2 Extension** — detect Netlify site and Railway service linked to this repo
2. **Step 10.6** — wait for preview deploys, run E2E smoke against real URLs, update PR with preview links
3. **Task 11** added to the pipeline task list

**Base pipeline:** Read and execute ALL steps from `${CLAUDE_PLUGIN_ROOT}/skills/autofeature/SKILL.md`. Then apply the additions below at the indicated injection points.
Its step files are in `${CLAUDE_PLUGIN_ROOT}/skills/autofeature/steps/`. Read each as that step starts. An unfilled `CLAUDE_SKILL_DIR` placeholder in those files means that folder.

Only the user starts this command, by typing it. If you were not started by a typed `/autofeature:fullrun`, stop and tell the user the line to type.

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

## Settings

Set per user with `/plugin configure autofeature`. A value that still shows as a `${user_config...}`
placeholder has not been set: use the fallback beside it. Refer to these by name in the steps and
never paste a placeholder into a shell command.

| Setting | Value | Fallback when unset |
|---------|-------|---------------------|
| Default mode | `${user_config.default_mode}` | the owner file's `mode:`, else ask, as Step 1 of the pipeline says |
| Repos folder | `${user_config.repos_folder}` | the folder that holds the current repo, then `~/dev` |
| Ardour workspace | `${user_config.ardour_workspace}` | ask once, when a request names an Ardour handoff that can't be found |

## Pipeline

```
resume? → [trello?] → interrogate → scope-gate → plan → branch → cross-repo-coord →
  implement (parallel specialists) → verify (test-runner) → review (parallel + skills) → ship →
  [NEW] deploy-verify → cleanup checkpoint
```

## Steps

Read a step's file when that step starts, not before, and follow it to its end before opening the
next. After the conversation has been summarised, re-read the file for the step you are on before
doing anything else.

**`--steps`.** If the arguments are exactly `--steps`, print the table below and stop. Read nothing
else and run nothing.

This command is the autofeature pipeline plus three additions. Every step not listed in this table runs from the pipeline's own step file, under `${CLAUDE_PLUGIN_ROOT}/skills/autofeature/steps/`.

| Step | What it does | File |
|------|--------------|------|
| 1 | Task list addition: add Task 11 for deploy verification | `steps/01-task-list.md` |
| 2 | Platform detection: match the repo to a Netlify site and a Railway service | `steps/02-platform-detection.md` |
| 10 | PR body addition: a `## Preview` placeholder section | `steps/10-pr-preview.md` |
| 10.6 | Deploy verification: wait for preview deploys, E2E smoke against real URLs. **Updates the pull request.** Runs before the pipeline's Step 10.7, whose release question reports what it found. | `steps/10-6-deploy-verify.md` |

## Final Output Addition

Append to the standard `=== AutoFeature Complete ===` block:

```
Deploy verification:
  Netlify:   [NETLIFY_SITE_NAME] → [NETLIFY_PREVIEW_URL] ✓ / ✗ / n/a
  Railway:   [RAILWAY_SERVICE_NAME] → healthy ✓ / ✗ [error] / n/a
  E2E smoke: pass ✓ / fail ✗ / skipped / n/a
```

## File Reference

Inherits all file references from the autofeature pipeline (`skills/autofeature/SKILL.md`), plus:

### New Methodology (`${CLAUDE_PLUGIN_ROOT}/adapted/`)

| File | Purpose |
|------|---------|
| `feature-deploy-verify.md` | Deploy verification — Netlify polling, Railway log check, E2E smoke against preview URL, PR body update |
