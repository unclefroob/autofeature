---
name: fullrun
description: |
  Build an entire feature end-to-end including deploy verification against real infrastructure.
  Extends the standard autofeature pipeline with Railway and Netlify MCP integration.
  After ship: waits for preview deploys to complete, runs E2E smoke tests against real preview URLs, injects preview links into the PR body.
  Pipeline: interrogate → scope-gate → plan → branch → implement (parallel specialists) → test → review → ship → deploy-verify.
  Requires Railway MCP and/or Netlify MCP connected in Claude Code settings.
  Invoke as: /autofeature:fullrun [mode:] <feature description>
model: opus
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
  - Workflow
  - Skill
  - TaskCreate
  - TaskUpdate
  - Monitor
  - mcp__trello__get_card
  - mcp__trello__get_acceptance_criteria
  - mcp__trello__get_checklist_items
  - mcp__trello__add_comment
  - mcp__railway__check_railway_status
  - mcp__railway__list_projects
  - mcp__railway__list_services
  - mcp__railway__get_logs
  - mcp__railway__deploy
  - mcp__railway__list_variables
  - mcp__netlify__netlify-project-services-reader
  - mcp__netlify__netlify-deploy-services-reader
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the request says `model: fable`. If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature FullRun — With Deploy Verification

## What this command does differently from `/autofeature`

Runs the **identical pipeline** as `autofeature.md` with three additions:

1. **Step 2 Extension** — detect Netlify site and Railway service linked to this repo
2. **Step 10.6** — wait for preview deploys, run E2E smoke against real URLs, update PR with preview links
3. **Task 11** added to the pipeline task list

**Base pipeline:** Read and execute ALL steps from `${CLAUDE_PLUGIN_ROOT}/.claude/commands/autofeature.md`. Then apply the additions below at the indicated injection points.

---

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.


---

## Pipeline

```
resume? → [trello?] → interrogate → scope-gate → plan → branch → cross-repo-coord →
  implement (parallel specialists) → verify (test-runner) → review (parallel + skills) → ship →
  [NEW] deploy-verify → cleanup checkpoint
```

---

## Injection 1: Step 2 Extension — Platform Detection

After the standard Step 2 context gathering completes (after `HAS_E2E` is recorded in the Feature Brief), also run:

### Netlify Detection

```bash
# Check for Netlify config files
cat netlify.toml 2>/dev/null
ls _redirects public/_redirects 2>/dev/null
cat package.json 2>/dev/null | grep -i netlify
```

Match this repo to a Netlify project. The connector no longer returns a project's repository, so
match on what it does return:
- If `.netlify/state.json` exists, its `siteId` is the project. Read it with
  `mcp__netlify__netlify-project-services-reader` (`operation: "get-project"`, `params: { siteId }`).
- Otherwise call the same tool with `operation: "get-projects"` and
  `params: { projectNameSearchValue: "<repo name, or the name the repo's notes give>" }`, and compare each
  result's `name` and `urls.primarySiteUrl` with the repo name and any site URL in `netlify.toml`,
  the README or CLAUDE.md.
- One clear match: record it. Several or none: ask which project (CHECKPOINT) or record
  `HAS_NETLIFY=false` and say why (AUTOMATED). Never guess between two.
- If match found: record `HAS_NETLIFY=true`, `NETLIFY_SITE_ID` (the result's `id`), `NETLIFY_SITE_NAME` (its `name`)

### Railway Detection

```bash
# Check for Railway config files
ls railway.json railway.toml .railway/ 2>/dev/null
cat railway.json 2>/dev/null
```

Then use the Railway MCP to match this repo to a service:
- Call `mcp__railway__list_projects` to list available Railway projects
- Match by project name, service name, or connected repo against the current repo name
- If match found: record `HAS_RAILWAY=true`, `RAILWAY_PROJECT_ID`, `RAILWAY_SERVICE_NAME`

### Record in Feature Brief

Append to the `## Context` section:

```
HAS_NETLIFY = true | false
NETLIFY_SITE_ID = [id or "n/a"]
NETLIFY_SITE_NAME = [name or "n/a"]
HAS_RAILWAY = true | false
RAILWAY_PROJECT_ID = [id or "n/a"]
RAILWAY_SERVICE_NAME = [name or "n/a"]
```

**If neither Netlify nor Railway detected:**
> ⚠️ No Netlify site or Railway service matched this repo. Step 10.6 will be skipped — this run will behave identically to standard `/autofeature`.
Continue normally.

---

## Injection 2: Task List Addition (Step 1)

When creating the pipeline tasks via TaskCreate (only if a task-list tool is available, see `autofeature.md` Step 1), add one additional task:

```
Task 11: Deploy Verification → "Verifying preview deploys (Netlify + Railway)"
```

Set `addBlockedBy: [Task 10]` so it blocks on Ship. (Ship is Task 10 since the base pipeline added
Task 4 "Product Review.")

---

## Injection 3: PR Body Addition (Step 10)

When constructing the PR body in Step 10, append a `## Preview` section as a placeholder:

```markdown
## Preview
- Frontend: deploying…
- API staging: n/a
- E2E smoke: pending
```

This will be updated with real URLs after Step 10.6 completes.

---

## Step 10.6: Deploy Verification

**Runs after:** Step 10 (Ship — PR created, branch pushed)
**Runs before:** Step 11 (Cleanup Checkpoint)

(This is Step 10.6 so it does not clash with `autofeature.md` Step 10.5, which emits the Test Manifest. Do both: the manifest first, then this.)

Every wait in this step (deploy to finish, preview URL to answer) is counted and has a deadline from `orchestrator/run-limits.md` section 2. Follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md`.

Read and follow `${CLAUDE_PLUGIN_ROOT}/adapted/feature-deploy-verify.md`.

Pass it the following context:
- `HAS_NETLIFY`, `NETLIFY_SITE_ID`, `NETLIFY_SITE_NAME`
- `HAS_RAILWAY`, `RAILWAY_PROJECT_ID`, `RAILWAY_SERVICE_NAME`
- `HAS_E2E`, `E2E_TOOL`
- Current branch name
- PR number (from Step 10 output)
- The plugin folder `${CLAUDE_PLUGIN_ROOT}` (for test-runner.md reference)

---

## Final Output Addition

Append to the standard `=== AutoFeature Complete ===` block:

```
Deploy verification:
  Netlify:   [NETLIFY_SITE_NAME] → [NETLIFY_PREVIEW_URL] ✓ / ✗ / n/a
  Railway:   [RAILWAY_SERVICE_NAME] → healthy ✓ / ✗ [error] / n/a
  E2E smoke: pass ✓ / fail ✗ / skipped / n/a
```

---

## File Reference

Inherits all file references from `autofeature.md`, plus:

### New Methodology (`${CLAUDE_PLUGIN_ROOT}/adapted/`)

| File | Purpose |
|------|---------|
| `feature-deploy-verify.md` | Deploy verification — Netlify polling, Railway log check, E2E smoke against preview URL, PR body update |
