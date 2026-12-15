---
adapted-from: source/review.md, adapted/feature-review-checklist.md
changes: |
  - Removed gstack bin references entirely
  - Removed {{PLACEHOLDERS}}
  - Removed Greptile integration
  - Removed adversarial step (specialist subagents)
  - Removed scope drift and plan completion audit
  - Removed learnings search/log
  - Review checklist now lives in feature-review-checklist.md (referenced, not inline)
  - Added design check phase (references feature-design-check.md)
  - Kept Fix-First flow unchanged
  - Mode behavior unchanged (review is always the same regardless of mode)
status: ADAPTED
---

# Pre-Ship Code Review

Review the diff against the base branch for structural issues that unit tests don't catch. Fix-first — not read-only.

When the pipeline runs this (Step 9a of the autofeature pipeline), the passes below run as separate agents in
parallel. Run on its own, one reviewer can work through them in order. The checks are the same either way.

## Base branch

Repos differ (`main`, `master`, or `staging` for pull requests). Run `af-detect --online` once and
read its `base:` line. `$AUTOFEATURE_HOME/adapted/feature-ship.md` ("Base branch") says how it
chooses and what beats it. Each Bash call is a fresh shell, so **start every Bash call below that
uses `$BASE` with `BASE=<that branch>` written out**. Say in one line which base was picked and why.

---

## Step 1: Check branch

```bash
BASE=<base branch>   # written out, from `af-detect --online`
git branch --show-current
git diff "origin/$BASE" --stat
```

If on the base branch with no diff: stop — "Nothing to review."

---

## Step 2: Get the full diff

```bash
BASE=<base branch>   # written out, from `af-detect --online`
git diff "origin/$BASE"
```

**Read the entire diff before flagging anything.** Do not flag issues already resolved in the diff.

---

## Step 3: Critical and Informational Pass

Read `$AUTOFEATURE_HOME/adapted/feature-review-checklist.md` and apply all categories against the diff:

1. **Pass 1 (Critical):** Mongoose & Data Safety, SQL & Data Safety (only when the repo uses SQL), Race Conditions, Security (Auth & Input), Injection Vectors, Cryptographic Issues, Secrets Exposure, Swift/Kotlin critical, Enum Completeness
2. **Pass 2 (Informational):** Node/TypeScript, React, React Native, Swift, Kotlin, Completeness Gaps, CI/CD
3. **Testing Pass:** Missing negative-path tests, missing edge-case coverage, test isolation, flakiness risk, coverage gaps

For the Enum Completeness check: use Grep to find all consumers of sibling values. Read those files — this check requires reading code outside the diff.

---

## Step 4: Design Pass (frontend only)

Read `$AUTOFEATURE_HOME/adapted/feature-design-check.md`.

**Detect if frontend files changed:**
```bash
BASE=<base branch>   # written out, from `af-detect --online`
git diff "origin/$BASE" --name-only | grep -E '\.(tsx|jsx|ts|js|css|scss|sass|less|html|swift|xml)$' | grep -v -E '(test|spec|__tests__|\.test\.|\.spec\.)'
```

If frontend files are in the diff: run all 6 design check categories. Otherwise skip silently.

---

## Step 4b: DX Pass (developer-facing features only)

Read `$AUTOFEATURE_HOME/adapted/feature-devex-check.md`.

This pass checks developer experience quality for features that expose developer-facing surfaces:
- API endpoints, REST routes, GraphQL schema, webhooks
- CLI commands, flags, argument parsing
- Public library/SDK exports, type definitions
- Documentation changes (README, docs/, CHANGELOG, migration guides)

The file itself contains the applicability gate — it will self-exit if the diff has no
developer-facing surfaces. Run it unconditionally; it will determine its own scope.

---

## Step 5: Fix-First

### 5a: Classify findings

Per the Fix-First Heuristic in `feature-review-checklist.md`:
- **AUTO-FIX** — mechanical, one obviously right answer, low blast radius
- **ASK** — security/critical, requires design judgment, >20 lines, user-visible behavior

### 5b: Apply AUTO-FIX items

Apply directly. Output one line per fix:
`[AUTO-FIXED] [file:line] Problem → what was done`

### 5c: Batch ASK items

Present ALL ASK items in ONE `AskUserQuestion`:

```
Auto-fixed N issues. M need your input:

1. [CRITICAL] src/api/users.ts:42 — Missing auth check on DELETE /users/:id
   Fix: Add requireAuth() middleware
   → A) Fix  B) Skip

2. [CRITICAL] src/services/posts.ts:88 — Mongo filter built straight from req.query
   Fix: Pick and validate the allowed fields before querying
   → A) Fix  B) Skip

RECOMMENDATION: Fix both.
```

If ≤ 3 ASK items: individual AskUserQuestion calls are fine.

### 5d: Apply approved fixes

Apply fixes for items where user chose Fix.

### 5e: Re-test and re-review are capped

After fixes, the tests are run again (run once, with a limit, into a log, per
`$AUTOFEATURE_HOME/orchestrator/run-limits.md` section 1). If that turns up something to fix, the
cycle is review, fix, re-test, and it runs **at most 2 rounds** (run-limits section 3, counted in
the checkpoint file's `review_rounds`). Same failure twice means stop. After round 2, stop and
report what is still open instead of starting a third round.

---

## Step 6: Verify claims

Before finalizing:
- "This is safe" → cite the specific line proving it
- "This is handled elsewhere" → read and cite the handling code
- "Tests cover this" → name the test file and function
- "Probably fine" → flag as unverified, not assumed safe

---

## Step 7: Output summary

```
Review: N issues found
  AUTO-FIXED: M items
  FIXED (approved): K items
  SKIPPED: L items

Design: N issues found (or "Design: No frontend files changed.")
```

---

## Rules

- Read the full diff first. Never flag something already fixed in the same diff.
- Fix-first always. Review is not a report — it produces fixes.
- Be terse. One line problem, one line fix.
- Never commit or push — that's the ship step's job.
