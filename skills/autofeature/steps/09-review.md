## Step 9: Pre-Ship Review

Read `${CLAUDE_PLUGIN_ROOT}/adapted/feature-review.md`.

### 9a. Parallel review fan-out

Spawn these as simultaneous agents in a SINGLE message (each at **`model: "sonnet"`**, except the critical pass, which takes its Model Plan row — `opus` when E2 fired):

1. **Critical pass** — security, race conditions, SQL/NoSQL injection, unhandled enums, mass-assignment
2. **Informational pass** — type safety, async issues, completeness gaps
3. **Testing pass** — missing negative paths, edge cases, test isolation

If frontend files changed, also launch:
4. **Design pass** — reads `feature-design-check.md`, reviews changed UI files

If API/CLI/SDK/docs changed, also launch:
5. **DX pass** — reads `feature-devex-check.md`, reviews changed interface files

If the product has other apps (the sibling repos, or several clients in this one) and the change is something users see or a rule they rely on, also launch:
6. **Same change elsewhere** — an `autofeature:stack-surveyor` per sibling app, read-only: does this app have the same screen or rule, and does it now differ? Its answer goes under "Elsewhere" in the report. A sibling the user asked for is built in this run. One they did not ask for is reported, not built.

Each agent reads `feature-review-checklist.md` + the changed files, returns structured findings (CRITICAL / INFO / TESTING) with `file:line` references. Each brief also says: follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md` (the review agents read code, but the Testing pass may run tests).

### 9b. security-review skill

While the parallel agents run, invoke `security-review` if the feature touches ANY of:
- Auth, sessions, tokens, refresh flow
- File uploads
- User-supplied content rendered as HTML/markdown
- DB queries built from request input
- CORS/CSP/security headers
- Secret/env var loading
- External data deserialization

```
Skill({ skill: "security-review", args: "" })
```

Add findings to the same triage queue.

### 9b2. Patterns conformance check

If `PATTERNS_FILE` is set, also run the diff conformance check while the parallel agents run:

```
Skill({ skill: "autofeature:patterns", args: "check" })
```

Findings join the same triage queue (canon with `status: DRAFT` → triage as INFO/advisory). If the
skill isn't available, spawn the check agent inline per the "Check procedure" in
`${CLAUDE_PLUGIN_ROOT}/adapted/feature-patterns-audit.md` (`model: "sonnet"`). No `PATTERNS_FILE` →
skip silently.

### 9c. Fix-First triage

Collect all findings:
- **AUTO-FIX** — mechanical issues (typos, missing await, wrong type, missing null check, unused import)
- **ASK** — judgment calls (architecture, naming, abstraction)

Apply auto-fixes immediately. Batch ASK items into a single AskUserQuestion call (CHECKPOINT) or apply 6 decision principles (AUTOMATED).

After fixes: re-run test-runner, then `af-test-diff [working copy]` (Step 8e). When the fixes changed anything a user can see or do, drive those flows once more (Step 8f). A second review round reads **the fixes**, not the whole diff again.

**Review rounds are capped** (`${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md` section 3: review, fix,
re-test is 2 rounds; the whole run has 6 fix rounds). Before starting each round, read `## Limits` from
the checkpoint, and write `review_rounds` and `fix_rounds_this_run` increased by one BEFORE applying
the fixes. Failures from the re-test follow the Step 8d rules (same failure twice means stop, blocked
is not retried, no weakening a test). When the cap is reached, list the findings still open, write the
state to the checkpoint and stop. This holds in AUTOMATED mode too.

### 9d. simplify skill (skip for `micro` tier)

Simplify runs once (`simplify_rounds` is 0 of 1). Write `simplify_rounds: 1 of 1` to the checkpoint
before invoking it.

```
Skill({ skill: "simplify", args: "" })
```

If simplify makes changes, run test-runner once more. If that run fails, do not start another
simplify round: report it and stop (run-limits section 4).
