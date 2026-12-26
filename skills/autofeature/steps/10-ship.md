## Step 10: Ship

Read `${CLAUDE_PLUGIN_ROOT}/adapted/feature-ship.md`.

### 10a. Single repo

Everything here happens in the working copy from Step 6. The user's checkout is not touched.

1. Pre-flight (branch check, diff summary, `af-test-diff` CLEAN or every finding named)
2. Merge base branch (resolve any conflicts → emergency stop if not auto-resolvable)
3. Final test-runner run, whole suite — paste summary, do not claim passing without evidence
4. Patterns write-back — if this run made a convention decision `PATTERNS_FILE` doesn't cover
   (created a new canonical helper, standardized a new response case, introduced the first
   dependency of a kind), append the dated Decisions-log line + section entry per the
   "Write-back protocol" in `feature-patterns-audit.md`. **Additions only** — changing an
   existing Canonical entry is flagged `⚖` in the PR body instead, never edited
   Then the project file: add what this run learned about the repo, per "Who writes the project file"
   in `${CLAUDE_PLUGIN_ROOT}/orchestrator/project-file.md`. Nothing private goes in it. When it has no
   `## Release` lines, work them out now (Step 10.7a says where to look) and add the ones that are certain
5. Bisectable commits (one logical change per commit)
6. Push
7. Create PR via `gh pr create`

### 10b. Cross-repo coordinated ship

Order matters because frontends depend on the API:

```
1. Ship API repo first
2. Check the API pull request for checks, and wait for them only if it has any (see below)
3. Ship CMS / website (any backend-adjacent web)
4. Ship mobile / desktop last
```

**Pull request checks.** Many repos have none, so first look:

```bash
PR=[API pull request number or URL]
gh pr checks "$PR" 2>&1 | head -20
```

- **No checks reported** (the output says there are no checks): say "no pull request checks on [repo]" in the run notes and go straight to step 3. Do not wait.
- **The project file says `checks: none`:** do not wait, and a failing check stops nothing. Name it in the notes and go to step 3. The tests run on this machine are the evidence.
- **Checks exist:** wait for them with `af-wait` and the pull-request-check deadline in `orchestrator/run-limits.md` section 2 (15 minutes). That is longer than a shell call may run in the foreground, so run this call with `run_in_background: true` and act when its finished notice arrives. Do not poll it. Set the variable again inside the same Bash call, since a variable from an earlier call is gone.

```bash
PR=[API pull request number or URL]
af-wait cmd --deadline 900 --every 10 -- sh -c "! gh pr checks '$PR' 2>&1 | grep -qiE 'pending|queued|in_progress'"
gh pr checks "$PR" 2>&1 | head -30
```

  The finished notice starts a new turn on the session's model. When that matters (a Fable
  session that did not ask for Fable), hand the wait to an agent on `sonnet` instead, in the
  foreground, and have it return the last lines.

  All passing: continue to step 3. Any failing, or `DEADLINE PASSED`: stop, report the last 30 lines, and do not ship the other repos. This holds in AUTOMATED mode too (run-limits section 4).

Update `.autofeature/coordination.md` per repo as each ships.

### 10c. PR body template

The wording follows the owner file and the repo's voice file. A person reads this: plain sentences, what
changed for the user first.

```markdown
## Summary
[1-3 bullet points of what was built]

## Architecture
[brief, if non-obvious — link to Feature Brief]

## Test results
- Unit: [counts from test-runner]
- E2E:  [counts or "n/a"]

## Review
- Auto-fixed: N findings
- Approved by user: M findings
- Skipped (with reason): K findings
- Security review: [skill summary or "n/a"]
- Patterns check: [CONFORMS / N findings triaged / "n/a" — no patterns.md]
- Simplify pass: [N improvements or "n/a"]

## Cross-repo
[for coordinated runs — link to sibling PRs]

## Manual test steps
1. [...]
```

**Started from an Ardour handoff?** Open the body with one line naming the pack (client, feature,
ready or draft, and the requirements version when the pack gives one) and add a
`## From the Ardour handoff` section: the AC numbers covered, what was left out and the Q number it
waits on, any fact found wrong with what is true, and anything decided in this run that Ardour has
not recorded (`${CLAUDE_PLUGIN_ROOT}/orchestrator/ardour-pack.md`, sections 2f and 2g).

Output the PR URL(s). The run is not over: Step 10.5 writes the test manifest and Step 10.7 asks about
the release.
