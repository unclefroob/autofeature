---
status: CUSTOM
description: Deploy verification step for autofeature fullrun. Uses Railway and Netlify MCPs to confirm preview deploys succeed, run E2E smoke tests against real URLs, and inject preview links into the PR body.
---

# Feature Deploy Verify

Post-ship verification that the feature is correctly deployed to preview/staging environments.
Reads `HAS_NETLIFY`, `NETLIFY_SITE_ID`, `HAS_RAILWAY`, `RAILWAY_PROJECT_ID` from the Feature Brief.

**When invoked:** After the PR is created (fullrun Step 10). Branch has been pushed.
**Outcome:** Preview URLs injected into PR body, E2E smoke run against real deployment.
**Hard stops:** Deploy failure, deploy crash loop, E2E smoke failure that is not an environment config issue.

---

## Pre-flight: MCP Availability Check

Before proceeding, check which of the Railway and Netlify connectors this session has. Netlify
previews are read from GitHub (Step 1), so Step 1 runs without the Netlify connector too; only the
reason for a failed deploy needs it.

If the Railway connector is not available and Railway was detected:
> ⚠️ Railway MCP is not connected. Skipping Railway deploy verification.
> To enable: run `claude mcp list` to check MCP status.

Degrade gracefully — skip the unavailable platform, continue with what's available.

---

## Step 1: Netlify Deploy Verification (if HAS_NETLIFY=true)

### 1a. Wait for Netlify to report on this commit

Netlify builds a preview for the pull request and reports it on the commit in GitHub, as a status
whose name starts with `netlify/`. Read it from there. The Netlify connector cannot list a site's
deploys, so it cannot find a branch's deploy by itself.

Follow `orchestrator/run-limits.md` section 2 (deploy deadline: 10 minutes). One Bash call, with
`timeout: 600000` on the call:

```bash
SHA=$(git rev-parse HEAD)
Q='[.statuses[] | select(.context | startswith("netlify/"))][0] | "\(.state) \(.target_url)"'
af-wait cmd --deadline 300 --every 10 -- sh -c \
  "gh api 'repos/{owner}/{repo}/commits/$SHA/status' --jq '$Q' 2>/dev/null | grep -qE '^(success|failure|error)'"
echo "netlify: $(gh api "repos/{owner}/{repo}/commits/$SHA/status" --jq "$Q" 2>/dev/null)"
```

That waits up to 5 minutes. `null null` or an empty answer means Netlify has not reported on this
commit at all.

### 1b. Act on what it printed

| Printed | Action |
|---------|--------|
| `success <address>` | ✓ The address is `NETLIFY_PREVIEW_URL` (it looks like `https://deploy-preview-<PR number>--<site name>.netlify.app`) |
| `failure` or `error` | ✗ **HARD STOP**. Get the reason (below) and present it to the user |
| `pending` after check 30 | Run the same call once more, which brings the wait to 10 minutes. Still `pending`: stop waiting and ask (below) |
| `null null` or `nothing` after check 30 | Warn and skip. This site does not build previews for pull requests, or is not linked to this repo |

**The reason for a failed deploy.** The deploy's id is the last part of the status link, or of a
Netlify check's link on the same commit:

```bash
gh api "repos/{owner}/{repo}/commits/$(git rev-parse HEAD)/check-runs" \
  --jq '.check_runs[] | select(.app.slug == "netlify") | .details_url'
```

Read that deploy with `mcp__netlify__netlify-deploy-services-reader`
(`{ operation: "get-deploy", params: { deployId } }`) and report its state and error message. If the
connector is not available, give the user the link instead.

**Still going after 10 minutes.** Write the state to the checkpoint, report the last line printed, and ask. Ask with `AskUserQuestion`, not a typed menu: a typed menu ends the turn and hands the run to the session's model. Print this first:
> Netlify deploy is still in progress after 10 minutes.

Then one question with these choices:
- **Wait 5 more minutes** — one more run of the same call, once only
- **Skip Netlify check** — include partial results in the PR
- **Stop entirely** — end the run here

This holds in AUTOMATED mode too: do not wait again on your own.

### 1c. Output

```
Netlify: [NETLIFY_SITE_NAME] → [NETLIFY_PREVIEW_URL] ✓
```

---

## Step 2: Railway Deploy Verification (if HAS_RAILWAY=true)

### 2a. Read service logs

Use Railway MCP `get-logs` for `RAILWAY_SERVICE_NAME` in `RAILWAY_PROJECT_ID`.
Request the last 80 lines, focusing on entries since the push timestamp.

### 2b. Assess health

Scan logs for signals:

**Healthy signals:**
- `Server listening on port`, `listening on`, `ready`, `started`
- `Connected to MongoDB`, `database connected`
- HTTP 200/201 responses in access logs

**Crash signals:**
- `Error:` at start of line, `UnhandledPromiseRejection`
- `ECONNREFUSED`, `EADDRINUSE`, `Cannot find module`
- Process exit with non-zero code
- Container restart / crash loop

| Observation | Assessment | Action |
|-------------|-----------|--------|
| Healthy signal present, no crashes | ✓ Healthy | Continue |
| No logs yet (cold start) | `sleep 30` in its own Bash call, read the logs again, once only. Still nothing: treat as ambiguous (warn + continue) | |
| Crash signal found after push timestamp | ✗ **HARD STOP** | |
| Ambiguous (no clear signal) | Warn + continue | |

On crash: extract the error lines (first 5), present to user. Optionally invoke `feature-investigate.md` with the Railway log as context.

### 2c. Output

```
Railway: [RAILWAY_SERVICE_NAME] → healthy ✓
Railway: [RAILWAY_SERVICE_NAME] → ✗ [error summary]
```

---

## Step 3: E2E Smoke Test Against Netlify Preview (if HAS_E2E=true AND NETLIFY_PREVIEW_URL obtained)

Run the golden-path Playwright test against the real preview URL — not localhost.

```
Agent({
  run_in_background: false,
  description: "E2E smoke test against Netlify preview",
  subagent_type: "autofeature:test-runner",
  model: "sonnet",  // floor — orchestrator/model-tiers.md
  prompt: "Job: Run the Playwright golden-path test against the Netlify preview URL.
  Override the Playwright baseURL to: [NETLIFY_PREVIEW_URL]
  Run only the golden path test file written during implementation (Step 7c).
  Mode: e2e.

  This is a real deployed environment — not localhost. Expect higher latency.
  Use waitForLoadState('networkidle') and generous timeouts (10s+ for navigation).
  Follow [full path of $AUTOFEATURE_HOME/orchestrator/run-limits.md] (run once, CI=1, a timeout, output to a log under
  .autofeature/logs/, report timed out / never exited / killed as distinct results).
  Return: pass/fail, any errors (first 3 lines max), duration."
})
```

**On failure, classify the cause:**

1. **Environment config issue** (auth redirect, missing env var in Netlify, CORS from preview URL): warn, note "smoke test not applicable to this preview environment without additional config", set `E2E_SMOKE_RESULT=skipped (env config)`, continue.

2. **Real regression** (component broken, API error, JS exception): **HARD STOP** — this feature works locally but fails in the real deployment. Invoke `feature-investigate.md` with the Playwright error as context.

3. **Flake** (timeout on first run): retry once. If still failing, treat as environment config issue.

---

## Step 4: Update PR Body

After verification completes, update the PR to include preview URLs:

```bash
PR_NUM=$(gh pr view --json number -q .number)
CURRENT_BODY=$(gh pr view --json body -q .body)

PREVIEW_BLOCK="## Preview
- Frontend: ${NETLIFY_PREVIEW_URL:-n/a}
- API staging: ${RAILWAY_STAGING_URL:-n/a}
- E2E smoke: ${E2E_SMOKE_RESULT:-n/a}"

gh pr edit "$PR_NUM" --body "${CURRENT_BODY}

${PREVIEW_BLOCK}"
```

If `gh pr edit` fails: print the preview block and instruct the user to add it manually.

---

## Cross-Repo Coordination

For cross-repo runs (multiple repos in `.autofeature/coordination.md`):

Run verification in ship order:
1. **API repo first** → Railway verification (backend must be healthy before frontend smoke)
2. **Web repos** → Netlify verification + E2E smoke test against the now-verified API
3. Record each repo's result in `.autofeature/coordination.md`

Do NOT proceed to the next repo's verification if a previous one hits a hard stop.

---

## Output Block

```
=== Deploy Verification ===
Netlify:   [NETLIFY_SITE_NAME] → [NETLIFY_PREVIEW_URL] ✓ / ✗ [error] / n/a
Railway:   [RAILWAY_SERVICE_NAME] → healthy ✓ / ✗ [error] / n/a
E2E smoke: pass ✓ / fail ✗ / skipped (env config) / n/a
PR updated: yes / no
```
