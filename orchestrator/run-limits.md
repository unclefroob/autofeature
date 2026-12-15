---
status: CUSTOM
purpose: Limits on slow commands, waits and repeating cycles. Every command, agent and methodology file follows this.
---

# Run limits

Nothing in a run is allowed to hang, and nothing is allowed to go round in circles. These rules
apply to the orchestrator and to every agent it starts. When a brief hands work to an agent that
will run tests, builds or servers, the brief says "follow `orchestrator/run-limits.md`".

Where these came from: a read of every session transcript from October to mid-December 2026.
Runs that looked stuck were, in order, waiting in the machine's memory queue, a healthy test
command crossing the 120-second shell limit, a wait loop the agent wrote for itself with no
deadline, a crash, a command waiting for typed input, and a test process that finished but never
exited. The same failing command run over and over was rare. Watch mode never came up.

## 1. Slow commands (tests, builds, installs, server starts)

**Run it once, with a limit, into a log.**

```bash
CI=1 timeout --signal=TERM --kill-after=15 <limit> <command> < /dev/null > <log> 2>&1; echo "exit=$?"
```

- `CI=1` and the closed input (`< /dev/null`) stop anything waiting for a keypress, a watch
  prompt or an install question.
- Use the run-once form of the command. Never a watch mode. If a repo's `test` script starts a
  watcher, use its run-once script or flag (`test:run`, `--run`, `--watchAll=false`).
- Write to a log file under `.autofeature/logs/`. Do not pipe a slow command through `tail` or
  `head`: a pipe prints nothing until the command ends, so slow and hung look the same, and it
  swaps the command's exit code for the pipe's. Read the end of the log afterwards.
- The exit code is the verdict. `exit=0` passed. `exit=124` hit the limit. `exit=137` was killed
  (by the limit's second signal, or by the machine running out of memory). Anything else failed.
- `.autofeature/logs/` and `.autofeature/run-state/` are scratch and must never be committed.
  Before the first slow command of a run in a repo, run this once. It adds both to the repo's
  local exclude file when they are not already ignored, which changes nothing that is tracked:
  ```bash
  mkdir -p .autofeature/logs; git check-ignore -q .autofeature/logs || printf '.autofeature/logs/\n.autofeature/run-state/\n' >> "$(git rev-parse --git-path info/exclude)"
  ```
- On a Mac, `timeout` and `setsid` are not installed by default. Use `gtimeout` (from Homebrew's
  coreutils) in place of `timeout`. If neither exists, say so and ask before running anything slow
  without a limit. In place of `setsid ... &`, start the server as its own Bash call with
  `run_in_background: true` and stop it by stopping that background task.

**Limits.** Sized from real runs, where a healthy test run takes under 3 minutes at the median
and 1 in 10 takes more than 5.

| Kind | Limit |
|------|-------|
| Unit or integration tests | 30 minutes |
| Browser or device end-to-end tests | 45 minutes |
| Build | 20 minutes |
| Dependency install | 10 minutes |

A repo may set its own in `.autofeature/limits.md`, and the file is read before the first slow
command of a run. One line per kind, in minutes. A repo with a known long suite should raise its
number, and a repo whose whole suite takes seconds should lower it, so a hang is caught sooner.

```
tests: 45
e2e: 60
build: 20
install: 10
```

**Give the shell call room.** The default limit on a shell call is 120 seconds, which is shorter
than an ordinary test run. For every slow command do one of these.

- Expected under 9 minutes: pass `timeout: 600000` on the Bash call.
- Anything longer, or unknown: pass `run_in_background: true`, carry on with other work or end the
  turn, and act when the finished notice arrives. Do not poll it.
- In a command's own main loop, hand a slow test or build to the `test-runner` agent instead of
  ending the turn on it. A finished notice starts a new turn, and a new turn runs on the session's
  model, not the command's (`orchestrator/model-tiers.md`). An agent keeps its model however long
  it waits.

**The memory queue is not a hang.** Some machines hold a test or build until there is memory for
it and print `[heavy-slot] Waiting`. That is waiting to start. Do not stop it, do not start a
second copy, do not report it as stuck. Time in the queue counts against the shell call's limit
but not against `timeout`, which is one more reason to run in the background. If the queue itself
gives up (`Gave up after`), report that and stop. Do not retry in a loop.

**Results**

| What happened | What to do |
|---------------|------------|
| Passed or failed inside the limit | Report it. |
| Hit the limit with no summary line in the log | "Timed out." Run the one test file that was running, alone, once, with its full output. Then report. Never re-run the whole suite blind. |
| Hit the limit and the log already holds the summary line | "Finished but never exited" (an open timer, socket or database connection). Keep the results, stop the process, report it as a finding. Do not re-run. |
| The shell call's own limit passed before the command's | Read the end of the log before anything else. Summary line there: finished but never exited, as above. Still printing progress: it is slow, not stuck, so let it run in the background to its limit. Nothing new for several minutes: timed out, as above. |
| Killed with `exit=137` | Report it as killed, with free memory at the time (`free -g`). Do not re-run until the cause is known. |

**Stop what you started.** Every server, emulator, proxy or daemon a step starts is stopped by
that step before it returns, by process group and not just the parent. Before starting a server,
check its port. One already there is reused or reported, never started on top of.

## 2. Waiting

Every wait has a deadline and a next move. This covers a server becoming ready, an emulator or
simulator booting, a deploy, a pull request check, the Mac hand-off and an element in a browser.

```bash
for i in $(seq 1 60); do curl -sf -m 2 http://127.0.0.1:3000/health > /dev/null && { echo READY; break; }; [ "$i" = 60 ] && echo "NOT READY after 60 checks"; sleep 2; done
```

- The loop is counted. Never `until ...; do sleep; done` and never `while true`, which wait for
  ever when the thing never comes.
- Never wait on a lock file or folder another run left behind. Report it.
- Give the wait's shell call room, as for any slow command. The default limit on a shell call
  is 120 seconds, which is shorter than even the 2-minute wait above. A wait of up to 9 minutes
  passes `timeout: 600000`. A longer one runs with `run_in_background: true`, and the run acts
  when its finished notice arrives.
- End the wait by printing what happened (`READY` or `NOT READY after N checks`), so the next
  step never has to guess.
- Keep the names of test tools out of a wait command's text. The memory queue matches on the
  text and will hold a harmless wait as if it were a test run.

| Waiting for | Deadline |
|-------------|----------|
| Local server ready | 2 minutes |
| Emulator or simulator boot | 5 minutes |
| Deploy to finish | 10 minutes |
| Pull request checks | 15 minutes |
| A reply from another session (Mac hand-off) | 20 minutes |

When the deadline passes: collect the last 30 lines of the relevant log, stop what was started,
and report. A wait is retried once at most, and only when something was changed first.

## 3. Cycles

Counts are kept on disk, in the run's checkpoint file under `.autofeature/checkpoints/`, in a
block like this. They are written before the attempt, not after, so a summary or a resume cannot
reset them. A run with no checkpoint file yet creates one for this.

```markdown
## Limits
- fix_attempts: 1 of 3 (tests/orders.spec.js "rejects an empty cart")
- last_failure: "expected 400, got 500" (same as previous attempt: no)
- failed_hypotheses: 1 of 3
- review_rounds: 0 of 2
- simplify_rounds: 0 of 1
- fix_rounds_this_run: 1 of 6
- agents_started: 7 of 40
```

| Cycle | Cap |
|-------|-----|
| Fix attempts for one failing test | 3: first try, one retry on Sonnet, one retry on Opus (the ladder in `model-tiers.md`) |
| Failed hypotheses while investigating one failure | 3 |
| Review, fix, re-test | 2 rounds |
| Simplify, re-test | 1 round |
| Fix rounds in a whole run | 6 |
| Agents started in a whole run | 40 |

- **Same failure twice means stop.** The same test failing with the same message after a fix is
  not a reason for a third try at the same idea. Before any retry, write to the checkpoint what
  is different this time. If nothing is, stop.
- **A failure that no change to the code can fix is not retried at all.** A test that needs a
  host, a secret, a service or a device this machine does not have is reported as blocked.
- **No way out by weakening the test.** Skipping, deleting or loosening a test that existed
  before the run does not count as passing, unless changing that test was the request. A fix that
  touches anything the tests lean on (a helper, a stand-in server, a fixture file) is named in the
  report with the file and why the assertions still check the same thing.
- **An agent that stops at its turn limit** is messaged once to report what it has. It is not
  started again from nothing.

## 4. Stop means stop

At any limit in this file the run writes its state to the checkpoint, reports what it was doing,
what it tried and the last log lines, and waits. This holds in AUTOMATED mode too. A limit is
never a prompt to try something cleverer.
