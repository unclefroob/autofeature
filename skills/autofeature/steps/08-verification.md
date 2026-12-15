## Step 8: Verification Gate

**The Iron Law: no completion claim without fresh evidence.**

### 8a. Unit + integration tests via test-runner agent

```
Agent({
  run_in_background: false,
  description: "Run unit/integration suite",
  subagent_type: "autofeature:test-runner",
  model: "sonnet",            // mechanical — orchestrator/model-tiers.md
  prompt: "Job: Run the unit and integration test suite for repo at [pwd].
  Mode: unit (auto-detect command).
  Follow ${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md for time limits, waits and retries.
  Return a structured summary."
})
```

The test-runner returns a <2KB summary. The orchestrator NEVER ingests full test logs.

### 8b. Playwright E2E (if HAS_E2E=true)

```
Agent({
  run_in_background: false,
  description: "Run Playwright suite",
  subagent_type: "autofeature:test-runner",
  model: "sonnet",            // mechanical — orchestrator/model-tiers.md
  prompt: "Job: Run the Playwright E2E suite for repo at [pwd].
  Mode: e2e.
  Follow ${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md for time limits, waits and retries.
  Return a structured summary."
})
```

### 8c. Cross-repo: run test-runner per repo

For coordinated runs, run unit tests in EACH repo. Track results in `.autofeature/coordination.md`. Do NOT proceed to ship if any repo fails.

### 8d. Failure handling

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
