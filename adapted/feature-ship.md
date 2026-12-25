---
adapted-from: source/ship.md
changes: |
  - Removed all gstack bin references (gstack-review-log, gstack-slug, gstack-metrics, etc.)
  - Removed eval suites step (gstack-specific)
  - Removed Greptile integration
  - Removed document-release auto-invoke
  - Removed test-lane (gstack-specific test runner) — detect project test command instead
  - Removed adversarial step, learnings log, scope drift, plan completion audit
  - Removed VERSION file management (projects may not use gstack versioning)
  - Simplified CHANGELOG to optional (only if project has one)
  - Kept: merge base, run tests, pre-landing review, bisectable commits, push, create PR
  - Added: tech stack test command detection
  - Both modes behave the same — ship is always non-interactive except for hard stops
status: ADAPTED
---

# Feature Ship

Non-interactive ship workflow. Merge base → run tests → review → commit → push → PR.

**Hard stops (always ask):**
- On the base branch
- Merge conflicts that can't be auto-resolved
- Test failures in new code (not pre-existing)
- Pre-landing review finds ASK items (security/critical issues)

**Never stop for:**
- Uncommitted changes (always include them)
- Commit message approval (auto-commit)
- Auto-fixable review findings

---

## Base branch

Not every repo uses `main`. Some use `master`, and some ship through `staging` (pull requests go
there, not to the default branch). Work the base out once, with the script the plugin ships:

```bash
af-detect --online
```

Read its `base:` line, for example `base: staging (most of the last 10 merged pull requests went
there)`. The order it uses: `staging`, when `origin/staging` exists and the repo's notes
(`CLAUDE.md` or `.autofeature/patterns.md`) say pull requests go there. Then wherever most of the
last ten merged pull requests went. Then origin's default branch, then `main` or `master`.
`--online` lets it fetch from origin and read the merged pull requests. Without it nothing leaves
the machine and the pull request history is skipped.

- A base named by the request, or by the repo's notes, beats the script. Use that one.
- Say in one line which base was picked and why, and carry on with that pick.
- If the line says `base: none`, ask the user.
- Each Bash call is a fresh shell, so a variable does not carry over. **Start every later Bash
  call that uses `$BASE` with `BASE=<that branch>` written out** (`BASE=staging`). The other
  methodology files that need a base do the same.

---

## Step 1: Pre-flight

```bash
BASE=<base branch>   # written out, from the "Base branch" section
git branch --show-current
git status
git diff "origin/$BASE...HEAD" --stat
git log "origin/$BASE..HEAD" --oneline
```

1. If on the base branch (or on main/master): **ABORT** — "Ship from a feature branch."
2. If no diff: **ABORT** — "Nothing to ship — no changes against the base branch ($BASE)."
3. Output: branch name, base branch, number of commits, files changed.

---

## Step 2: Detect test command

Check CLAUDE.md first. A test command written there is the one to use.

If it names none, ask the script:

```bash
af-detect --field test     # the run-once test command, for example: npm run test -- --watchAll=false
af-detect --field e2e      # the browser or device test command, when the repo has one
```

It reads the repo's own scripts first and picks the form that runs once and ends, never a watch
mode. For an Xcode project it prints the command with `<scheme>` and `<device>` left to fill in.
For a repo that keeps each layer in its own folder, plain `af-detect` lists each folder's command
under `parts`.

If it prints nothing, use AskUserQuestion to ask.

Every test run goes through `af-run` (`${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md`
section 1), never straight into the shell.

---

## Step 3: Merge the base branch

```bash
BASE=<base branch>   # written out, from the "Base branch" section
git fetch origin "$BASE" && git merge "origin/$BASE" --no-edit
```

**If merge conflicts:**
- Auto-resolve simple conflicts (CHANGELOG ordering, package-lock version bumps)
- **STOP** for complex conflicts — show them and ask how to resolve

**If already up to date:** Continue.

---

## Step 4: Run tests

Run the detected test command once, through `af-run`. It sets the time limit (30 minutes for unit
or integration tests, or the repo's own in `.autofeature/limits.md`), writes the log and prints
one verdict line. `$AUTOFEATURE_HOME/orchestrator/run-limits.md` section 1 has the rest.

```bash
af-run --kind tests -- npm test          # the command from Step 2, in its run-once form
```

Pass `timeout: 600000` on the Bash call if the run is expected under 9 minutes. For a longer one,
hand it to the `test-runner` agent. The verdict line says `PASSED`, `FAILED`, `TIMED OUT`,
`WENT SILENT` or `FINISHED BUT NEVER EXITED`. What to do for each is in the run-limits "Results"
table.

**If tests fail:**
1. Read the failure output
2. Determine: is this failure in code from THIS branch or pre-existing?
3. If pre-existing (exists on the base branch too): note it, continue
4. If in-branch failure: **STOP** — fix the failing test before proceeding

Output: pass/fail counts, duration.

---

## Step 5: Pre-Landing Review

Run the review from `adapted/feature-review.md`:

1. `git diff "origin/$BASE"` (with `BASE=<base branch>` at the top of the call) — get the full diff
2. Run Critical Pass + Informational Pass
3. Apply Fix-First heuristic
4. Auto-fix AUTO-FIX items, commit fixed files
5. If ASK items remain, present via AskUserQuestion
6. If fixes were applied: **STOP** — re-run from Step 4. This review, fix, re-test loop is capped
   at 2 rounds (`$AUTOFEATURE_HOME/orchestrator/run-limits.md` section 3). After the second round,
   stop and report what is still open.

Output: review summary.

---

## Step 6: Commit (bisectable)

Group changes into logical commits. Each commit = one logical unit.

**Commit ordering:**
1. Infrastructure (config, migrations, new routes)
2. Core logic (services, models, business logic + their tests)
3. UI layer (components, screens, views + their tests)
4. Final: any remaining changes

**Commit message format:** `<type>: <summary>`
Types: `feat`, `fix`, `chore`, `refactor`, `test`, `docs`

**Rules:**
- Source file and its test file go in the same commit
- If total diff < 50 lines across < 4 files: single commit is fine
- Each commit must be independently valid (no broken imports)

```bash
git add [specific files]
git commit -m "feat: [summary]"
```

---

## Step 7: Verification gate

**IRON LAW: NO PUSHING WITHOUT FRESH TEST EVIDENCE.**

If any code changed during Steps 5-6 (review fixes, commits):

Run the same command as Step 4, the same way (time limit, log file, `exit=` verdict, per
`$AUTOFEATURE_HOME/orchestrator/run-limits.md` section 1), writing to `.autofeature/logs/ship-tests-final.log`.
Do not pipe it through `tail`.

If tests fail: **STOP**. Fix before pushing.

---

## Step 8: Push

A repo's pre-push hook may run lint and typecheck, so give the push a limit too.

```bash
af-run --kind build --limit 10 -- git push -u origin "$(git branch --show-current)"
```

If the verdict is `TIMED OUT` or `WENT SILENT`, report it with the last lines of output and stop.
Do not retry in a loop.

---

## Step 9: Create PR

Check if a PR already exists:

```bash
gh pr view --json url,number,state 2>/dev/null
```

If open PR exists: update the body.
If no PR: create one.

```bash
BASE=<base branch>   # written out, in this same call
gh pr create \
  --base "$BASE" \
  --title "feat: [feature name from branch/Feature Brief]" \
  --body "$(cat <<'EOF'
## Summary
[Summarize what this PR does — reference the Feature Brief if available]

## Changes
- [file/module]: [what changed]

## Unit Tests
- [test file]: [what is covered]

## Test Results
- Tests: [pass count] passing, [fail count] failing
- Command: [test command used]

## Pre-Landing Review
[Review summary — N issues found, M auto-fixed, K skipped]

## Test plan
- [ ] [manual test step 1]
- [ ] [manual test step 2]

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```

If `gh` is not available: output branch name and push URL, instruct to create PR manually.

Do not assume there are pull request checks, and do not assume there are none. Step 10b of the
pipeline looks, and waits with a deadline when there are some. The project file's `checks:` line wins:
where it says "none", a missing or failing check is not a blocker and the tests run here are the
evidence.

**Output the PR URL.**

---

## Rules

- **Never skip tests.** Test failures in new code = hard stop.
- **Never force push.** Regular `git push` only.
- **Never push without fresh verification evidence.**
- **Always use specific file names when staging.** Never `git add .` — it can include build artifacts, secrets, or generated files.
- **If CLAUDE.md has a different test command: use that, not the detected one.**
