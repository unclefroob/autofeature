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
there, not to the default branch). Work the base out with this snippet. Each Bash call is a fresh
shell, so `BASE` does not carry over: **paste the snippet at the top of every Bash call that uses
`$BASE`** (the other methodology files that need a base use this same snippet).

```bash
# Find the base branch. Order: named by the request or the repo's notes, then staging (only if
# origin/staging exists and the notes say pull requests go there), then wherever most of the last ten
# merged pull requests went, then origin/HEAD, then main/master.
BASE=""   # If the request or CLAUDE.md / .autofeature/patterns.md names a base branch, set it here: BASE=develop
if [ -n "$BASE" ]; then
  WHY="named by the request or the repo's notes"
else
  git fetch origin --quiet 2>/dev/null
  DEFAULT=$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null | sed 's#^origin/##')
  if [ -z "$DEFAULT" ]; then
    for b in main master; do git rev-parse --verify --quiet "origin/$b" > /dev/null && { DEFAULT=$b; break; }; done
  fi
  HAS_STAGING=no; git rev-parse --verify --quiet origin/staging > /dev/null && HAS_STAGING=yes
  NOTES_SAY_STAGING=no
  grep -hiE 'staging' CLAUDE.md .autofeature/patterns.md 2>/dev/null | grep -qiE 'pull request|\bPRs?\b' && NOTES_SAY_STAGING=yes
  PR_BASE=$(gh pr list --state merged --limit 10 --json baseRefName --jq '[.[].baseRefName] | group_by(.) | max_by(length) | .[0] // empty' 2>/dev/null)
  if [ "$HAS_STAGING" = yes ] && [ "$NOTES_SAY_STAGING" = yes ]; then
    BASE=staging; WHY="origin/staging exists and the repo notes say pull requests go there"
  elif [ -n "$PR_BASE" ] && git rev-parse --verify --quiet "origin/$PR_BASE" > /dev/null; then
    BASE=$PR_BASE; WHY="most of the last ten merged pull requests went there"
  else
    BASE=$DEFAULT; WHY="origin/HEAD, or whichever of main/master exists"
    [ "$HAS_STAGING" = yes ] && WHY="$WHY (origin/staging also exists, but nothing in the repo notes says pull requests go there)"
  fi
fi
[ -z "$BASE" ] && { echo "NO BASE BRANCH FOUND: ask the user"; exit 1; }
echo "BASE=$BASE ($WHY)"
```

The step always says in one line which base it picked and why (the `WHY` text), and carries on with
that pick. If no base can be found, ask the user.

---

## Step 1: Pre-flight

```bash
# (base-branch snippet from above goes here)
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

Check CLAUDE.md first — it may specify the test command explicitly.

If not, detect from project structure:

```bash
# Check package.json for test script
cat package.json 2>/dev/null | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('scripts',{}).get('test','NOT_FOUND'))" 2>/dev/null

# Swift / Xcode project
ls *.xcodeproj 2>/dev/null && echo "SWIFT_XCODE"
ls Package.swift 2>/dev/null && echo "SWIFT_SPM"

# Kotlin / Android
ls gradlew 2>/dev/null && echo "GRADLE"
```

**Test command mapping:**
- `npm test` / `npx vitest` / `npx jest` — Node.js / React / React Native
- `xcodebuild test -scheme [scheme] -destination 'platform=iOS Simulator,...'` — iOS/Xcode
- `swift test` — Swift Package Manager
- `./gradlew test` — Kotlin/Android unit tests
- `./gradlew connectedAndroidTest` — Kotlin/Android instrumented tests

If test command cannot be determined, use AskUserQuestion to ask.

---

## Step 3: Merge the base branch

```bash
# (base-branch snippet from above goes here)
git fetch origin "$BASE" && git merge "origin/$BASE" --no-edit
```

**If merge conflicts:**
- Auto-resolve simple conflicts (CHANGELOG ordering, package-lock version bumps)
- **STOP** for complex conflicts — show them and ask how to resolve

**If already up to date:** Continue.

---

## Step 4: Run tests

Run the detected test command once, with a time limit, into a log. Follow
`$AUTOFEATURE_HOME/orchestrator/run-limits.md` section 1 (30 minutes for unit or integration tests,
run-once form of the command, never a watch mode, never piped through `tail`).

```bash
# Example for Node.js
mkdir -p .autofeature/logs
CI=1 timeout --signal=TERM --kill-after=15 1800 npm test < /dev/null > .autofeature/logs/ship-tests.log 2>&1; echo "exit=$?"
```

Pass `timeout: 600000` on the Bash call if the run is expected under 9 minutes, otherwise
`run_in_background: true` and act when the finished notice arrives. Read the end of the log
afterwards. `exit=0` passed; `exit=124` hit the limit; `exit=137` was killed. What to do for a
timeout, a run that finished but never exited, or a kill is in the run-limits "Results" table.

**If tests fail:**
1. Read the failure output
2. Determine: is this failure in code from THIS branch or pre-existing?
3. If pre-existing (exists on the base branch too): note it, continue
4. If in-branch failure: **STOP** — fix the failing test before proceeding

Output: pass/fail counts, duration.

---

## Step 5: Pre-Landing Review

Run the review from `adapted/feature-review.md`:

1. `git diff "origin/$BASE"` (with the base-branch snippet at the top of the call) — get the full diff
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
CI=1 timeout --signal=TERM --kill-after=15 600 git push -u origin "$(git branch --show-current)" < /dev/null; echo "exit=$?"
```

If it times out (`exit=124`), report it with the last lines of output and stop. Do not retry in a loop.

---

## Step 9: Create PR

Check if a PR already exists:

```bash
gh pr view --json url,number,state 2>/dev/null
```

If open PR exists: update the body.
If no PR: create one.

```bash
# (base-branch snippet from above goes here, in this same call)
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

Do not wait for pull request checks. These repos run their checks locally and have no CI. If the
user asks to wait on a check that does exist, count the loop and stop at 15 minutes
(`$AUTOFEATURE_HOME/orchestrator/run-limits.md` section 2).

**Output the PR URL.**

---

## Rules

- **Never skip tests.** Test failures in new code = hard stop.
- **Never force push.** Regular `git push` only.
- **Never push without fresh verification evidence.**
- **Always use specific file names when staging.** Never `git add .` — it can include build artifacts, secrets, or generated files.
- **If CLAUDE.md has a different test command: use that, not the detected one.**
