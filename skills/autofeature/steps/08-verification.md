## Step 8: Verification Gate

**The Iron Law: no completion claim without fresh evidence.**

### 8a. Unit + integration tests via test-runner agent

```
Agent({
  run_in_background: false,
  description: "Run unit/integration suite",
  subagent_type: "autofeature:test-runner",
  model: "sonnet",            // mechanical — orchestrator/model-tiers.md
  prompt: "Job: Run the unit and integration test suite for repo at [working copy].
  Mode: unit (auto-detect command). Scope: the tests for this change against [base branch]; the whole suite only if none are found.
  Say in the summary which scope ran.
  Follow ${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md for time limits, waits and retries.
  Return a structured summary."
})
```

The test-runner returns a <2KB summary. The orchestrator NEVER ingests full test logs.

It runs the tests for the change, not the whole suite (`agents/test-runner.md`, "Scope"). The
final run before ship (Step 10a) is the whole suite.

### 8b. Playwright E2E (if HAS_E2E=true)

```
Agent({
  run_in_background: false,
  description: "Run Playwright suite",
  subagent_type: "autofeature:test-runner",
  model: "sonnet",            // mechanical — orchestrator/model-tiers.md
  prompt: "Job: Run the Playwright E2E suite for repo at [working copy].
  Mode: e2e. Scope: the spec files this change touched, else the whole e2e suite.
  Follow ${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md for time limits, waits and retries.
  Return a structured summary."
})
```

### 8c. Cross-repo: run test-runner per repo

For coordinated runs, run unit tests in EACH repo. Track results in `.autofeature/coordination.md`. Do NOT proceed to ship if any repo fails.

### 8d. Failure handling

**A run that did not finish is not a failing test.** `TIMED OUT`, `WENT SILENT`, `FINISHED BUT NEVER
EXITED` and `KILLED` get no fix attempt in this step. Do what the Results table in
`${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md` section 1 says (one file alone, once, for a time-out),
then report it with the likely cause and stop for the user. That holds even when the cause looks
obvious, and above all when it is in a test helper, a stand-in server or a fixture: changing what the
tests lean on to get a run to finish is the user's decision.

If tests fail: invoke `${CLAUDE_PLUGIN_ROOT}/adapted/feature-investigate.md` before attempting a fix. Iron Law: no fix without root cause. Write a regression test that fails without the fix and passes with it. Re-run test-runner after fixing.

**Limits (these hold in AUTOMATED mode too).** The caps, the same-failure-twice rule, the
blocked-is-not-retried rule and the no-weakening-a-test rule are in
`${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md` sections 3 and 4. Do not copy them from memory and do
not count from memory: a long conversation gets summarised or resumed and the count is lost. The counts
live in the `## Limits` block of the checkpoint file written in Step 7d.

Before EVERY fix attempt, in this order:
1. Read the `## Limits` block from the latest `.autofeature/checkpoints/*-impl.md`.
2. If the cap for this cycle is already reached, or the new failure is the same test with the same
   message as `last_failure` and nothing about the attempt is different, stop (run-limits section 4):
   write state to the checkpoint, report what was tried and the last log lines, and wait for the user.
3. If the failure cannot be fixed by a code change (a host, secret, service or device this machine
   does not have), mark it BLOCKED in the checkpoint and report it. Do not retry it.
4. Write the new count, `last_failure`, and one line on what is different this time into the
   checkpoint. Only then start the attempt.

Never skip, delete or loosen a test that existed before this run to get to green, unless changing that
test was the request.

### 8e. Weakened-test check

Before the checkpoint below, and again after every fix round, run

```bash
af-test-diff [working copy]
```

It compares the base branch with the working copy and lists any test file that existed before the
run and was deleted, skipped, cut down or had assertions taken out, and any test config change
that leaves tests out. `CLEAN` is the only pass. Each finding is either undone or named in the
checkpoint and the pull request with the reason it had to change. A finding nobody can explain is
a failed attempt, counted like any other. The plugin's stop check runs the same script and sends
the run back once when a finding is not named.

### 8f. Drive the real app, until a round is clean

Passing tests and clean code are not a working feature. Start the app and use it.

1. **Start it** with `af-serve` (web, API) or in the simulator or emulator, with the addresses, device and
   logins from the project file, on test data. Follow `${CLAUDE_PLUGIN_ROOT}/adapted/feature-test.md` for
   driving and `browser-session.md` for signing in.
2. **Walk every flow the feature touches, as each kind of user who can reach it** (a customer, a member of
   staff, an admin, somebody signed out). The normal path first, then empty, wrong, denied, slow, back,
   and twice in a row. Then the flows next to it that share a screen or data. Check that a write
   landed in the data, not only on the screen.
3. **Compare each screen with the approved design** when there is one (5a3, or one the user supplied):
   the same elements, the same words, the same states. Something missing or reinterpreted is a finding.
4. **Fix everything found** (`decisions.md` section 3), each with a test that fails without the fix.
   Then drive again, **including the flows the fixes touched**: fixes cause a good share of the next
   round's bugs.
5. **Stop when a whole round finds nothing,** or at 3 rounds (run-limits section 3). Where the same area
   breaks in two rounds, stop reading it and write a test that tries many random orders and values.

**Started from an Ardour handoff?** The checks in the pack's `acceptance.md` are among the flows to walk,
reported by AC number, and the pack's `shots/` are the approved design to compare with. A check marked
`[not by app use]` goes under "Not tested" with who checks it. One waiting on an open question is left out.

Write one line per flow into the checkpoint: which user, which platform, what was seen, which build.
A flow that could not be driven (no device, no login, no mail) goes under "Not tested" with the
reason. First try the cheap ways round it: a seeded account, a stand-in service, the session that has
the device (owner file, Sessions).

**How much.** Match it to the change. A wording fix is one look at the one screen. `micro` tier with
nothing a user can see skips this step. An API with no screen is driven with real requests.

**Failure escalation:** when a fix is handed back to a specialist, follow the retry ladder in
`orchestrator/model-tiers.md` (it matches run-limits section 3). 1st retry: **continue the same
agent** with `SendMessage` and the failure evidence, so it keeps what it knows (on a Fable session
that did not ask for Fable, a new agent on the same model in its place). 2nd retry: a **new**
`autofeature:<agent>` spawn on `opus` with `effort: "high"` and both failures. Then Emergency Stop:
ask with `AskUserQuestion`, where "Try once on Fable" may be one of the options. Append
each escalation to the Model Plan's **Escalations during run**. Any brief that hands a fix to an agent
that will run tests includes the line "follow `${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md`".

**CHECKPOINT:**
> Verification:
>
> Unit:  [test-runner summary]
> E2E:   [test-runner summary or "n/a"]
>

Then ask with `AskUserQuestion`: **Proceed to review**, **Add more tests** (for [scenario]) or **Stop here** (the user reviews by hand).
