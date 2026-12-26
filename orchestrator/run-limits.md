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

**Run it once, through `af-run`.** The plugin puts `af-run` on the path.

```bash
af-run --kind tests -- npm test
```

`--kind` is `tests`, `e2e`, `build` or `install` and picks the limits below. `af-detect --field
test` prints the repo's run-once test command (a command written in the repo's `CLAUDE.md` beats
it). A command that needs a shell goes in as `-- bash -c '<command>'`, and one that belongs in
another folder takes `--cwd <dir>`.

What `af-run` does, so no step has to remember to:

- Sets `CI=1` and closes the input, which stops anything waiting for a keypress, a watch prompt
  or an install question. Still give it the run-once form of the command, never a watch mode.
- Writes all output to a log under `.autofeature/logs/` and keeps that folder out of git (it adds
  it to the repo's local exclude file when it is not already ignored). So never pipe a slow
  command through `tail` or `head`: a pipe prints nothing until the command ends, so slow and
  hung look the same, and it swaps the command's exit code for the pipe's.
- Stops the whole process tree at a hard time limit, when the output goes quiet for too long, or
  when the summary line has printed and the process will not exit.
- Prints the end of the log and one verdict line, and exits with a code that says which.

| Verdict line | Exit code | Meaning |
|--------------|-----------|---------|
| `PASSED` | 0 | The command exited 0. |
| `FAILED` | the command's own | The command exited by itself with an error. |
| `TIMED OUT` | 124 | It reached the hard limit. |
| `WENT SILENT` | 123 | No output for the quiet limit. |
| `FINISHED BUT NEVER EXITED` | 122 | The summary printed and the process stayed alive. The results in the log are good. |
| `COULD NOT START` | 121 | The command was not found or could not run. |
| `STOPPED FROM OUTSIDE` | 128 + signal | The shell call was cancelled. The process tree was stopped with it. |

It needs only `python3`, so it works the same on a Mac, where `timeout` and `setsid` are missing.
A server that has to stay up is not a job for `af-run`. Start it with `af-serve` (below), which
waits for it with `af-wait` and keeps the list of what to stop.

**Limits.** Sized from real runs, where a healthy test run takes under 3 minutes at the median
and 1 in 10 takes more than 5.

| Kind | Hard limit | No output for |
|------|------------|---------------|
| Unit or integration tests | 30 minutes | 10 minutes |
| Browser or device end-to-end tests | 45 minutes | 15 minutes |
| Build | 20 minutes | 10 minutes |
| Dependency install | 10 minutes | 5 minutes |

A repo may set its own in `.autofeature/limits.md`, which `af-run` reads by itself. One line per
kind, in minutes. A repo with a known long suite should raise its number, and a repo whose whole
suite takes seconds should lower it, so a hang is caught sooner. `--limit` and `--quiet` on the
command line beat the file.

```
tests: 45
tests-quiet: 5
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
but not against `af-run`'s own limit, which only starts once the command does. If the queue itself
gives up (`Gave up after`), report that and stop. Do not retry in a loop.

**Results**

| What happened | What to do |
|---------------|------------|
| `PASSED` or `FAILED` | Report it. |
| `TIMED OUT` or `WENT SILENT` | Run the one test file that was running, alone, once, through `af-run`. Then report. Never re-run the whole suite blind. |
| `FINISHED BUT NEVER EXITED` | Something is holding the process open (a timer, a socket, a database connection). Keep the results, report it as a finding. Do not re-run. |
| The shell call's own limit passed before `af-run` printed its verdict | Read the end of the log before anything else. Summary line there: finished but never exited, as above. Still printing progress: it is slow, not stuck. Nothing new for several minutes: timed out, as above. |
| Exit code 137 | Killed, most often by the machine running out of memory. Report it with free memory at the time (`free -g`). Do not re-run until the cause is known. |

**Stop what you started.** Every server, emulator, proxy or daemon a step starts is stopped by
that step before it returns, by process group and not just the parent. Before starting a server,
check its port. One already there is reused or reported, never started on top of. `af-serve` does
all of that:

```bash
af-serve start --name api --port 3001 --ready url:http://127.0.0.1:3001/health -- npm run dev
af-serve add --name simulator --stop 'xcrun simctl shutdown "iPhone 15"'   # not a process it started
af-serve stop api          # or --mine for everything this session started
af-serve list --mine
```

| Line | Exit code | Meaning |
|------|-----------|---------|
| `READY` | 0 | Started and answering. |
| `REUSED` | 0 | Already answering, not started, not recorded, so never stopped by this run. |
| `PORT TAKEN` | 3 | Something holds the port and does not answer. Report it. |
| `NOT READY` | 124 or 1 | Deadline passed or it died. The log tail is printed and it was stopped. |
| `COULD NOT START` | 121 | Command not found. |

The plugin also stops a session's servers when the agent that started them finishes, when the
session ends, and, through a small watcher, when the session is killed outright. Something that
must outlive the session takes `--keep` (or `CLAUDE_KEEP_ALIVE=1`) and is only ever stopped by
name. A step still stops its own servers: the plugin is the safety net, not the plan.

**Build in a working copy, not the user's folder.** A run's code changes happen in a second
working copy beside the repo (`af-worktree`, autofeature Step 6). The user's checkout, branch and
uncommitted files are never switched, stashed or reset.

## 2. Waiting

Every wait has a deadline and a next move. This covers a server becoming ready, an emulator or
simulator booting, a deploy, a pull request check, the Mac hand-off and an element in a browser.

```bash
af-wait url http://127.0.0.1:3000/health --deadline 120
```

`af-wait` is on the path with the plugin. It waits for one thing and always stops at its deadline.

| Form | Ready when |
|------|------------|
| `af-wait port <port>` | Something is listening. |
| `af-wait url <url>` | The URL answers (any status below 500, or `--status <code>`). |
| `af-wait file <path>` | The file exists and is not empty. |
| `af-wait log <path> <regex>` | A line in the file matches. |
| `af-wait gone <port>` | Nothing is listening any more, after a teardown. |
| `af-wait cmd -- <command>` | The command exits 0. For anything the other forms cannot see: a booted emulator, a deploy status, pull request checks. |

- `--deadline <seconds>` (default 120) and `--every <seconds>` (default 2). `--pid <pid>` gives up
  at once if the process being waited on dies.
- Exit code 0 is ready, 124 is the deadline, 1 is "the watched process died". On anything but 0
  it prints what it last saw, so the next step never has to guess.
- Do not write a wait loop by hand. Never `until ...; do sleep; done` and never `while true`,
  which wait for ever when the thing never comes.
- Never wait on a lock file or folder another run left behind. Report it.
- Give the wait's shell call room, as for any slow command. The default limit on a shell call
  is 120 seconds, which is no longer than the default deadline. A wait of up to 9 minutes passes
  `timeout: 600000`. A longer one is an agent's job, not the main loop's (section 1).
- A wait longer than 9 minutes (a deploy, pull request checks) runs with `run_in_background: true`
  or under `Monitor`, and the step acts on the finished notice. In a pipeline's main loop on a
  session whose model the run did not ask for, hand it to an agent instead (section 1).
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
- drive_rounds: 1 of 3
- paid_calls: 7 of 20 (agreed: US$2)
- fix_rounds_this_run: 1 of 6
- agents_started: 7 of 40
```

| Cycle | Cap |
|-------|-----|
| Fix attempts for one failing test | 3: first try, one retry on Sonnet, one retry on Opus (the ladder in `model-tiers.md`) |
| Failed hypotheses while investigating one failure | 3 |
| Review, fix, re-test | 2 rounds |
| Simplify, re-test | 1 round |
| Drive the app, fix what it shows, drive again (Step 8f) | 3 rounds |
| Fix rounds in a whole run | 6 |
| Agents started in a whole run | 40 |

- **Same failure twice means stop.** The same test failing with the same message after a fix is
  not a reason for a third try at the same idea. Before any retry, write to the checkpoint what
  is different this time. If nothing is, stop.
- **A failure that no change to the code can fix is not retried at all.** A test that needs a
  host, a secret, a service or a device this machine does not have is reported as blocked.
- **The same command failing the same way three times is refused.** The plugin counts it across
  the whole session, not per agent, and refuses a fourth run until a person has said something.
- **No way out by weakening the test.** Skipping, deleting or loosening a test that existed
  before the run does not count as passing, unless changing that test was the request. A fix that
  touches anything the tests lean on (a helper, a stand-in server, a fixture file) is named in the
  report with the file and why the assertions still check the same thing. `af-test-diff` lists
  deleted, skipped and cut-down tests against the base branch, and the plugin sends a run back once
  when it finishes with one it did not name.
- **An agent that stops at its turn limit** is messaged once to report what it has. It is not
  started again from nothing.

## 4. Stop means stop

At any limit in this file the run writes its state to the checkpoint, reports what it was doing,
what it tried and the last log lines, and waits. This holds in AUTOMATED mode too. A limit is
never a prompt to try something cleverer.

Waiting means a question, not a message that ends the turn: send a `PushNotification` (when the
tool is there) with one line on what stopped, then ask with `AskUserQuestion`.

## 5. What the plugin checks by itself

The plugin ships hooks (`hooks/hooks.json`) that hold these rules even when a step forgets them.
They act from the moment an autofeature command has started in a session, typed or loaded by Claude (the `checks` setting, set
with `/plugin configure autofeature`, can make that `always` or `off`); stopping leftovers always happens.

| Check | When | What happens |
|-------|------|--------------|
| A spawned agent names no model, or names Fable when the user never asked for it | before the spawn | refused, with the reason |
| The same command failed the same way three times | before the fourth run | refused until a person speaks |
| A reply says tests pass with no test run since the last code edit, or the last run failed | when the agent or the session finishes | sent back once to run them or say where they ran |
| A reply says something was merged to a main branch, or is deployed, released or live, and nothing in the session did that or looked | when the session finishes | sent back once to check the real thing |
| Tests from before the run deleted, skipped or cut down, and not named | when the session finishes | sent back once |
| The conversation is about to be summarised | before the summary | a checkpoint is written and the step file and checkpoint are named in the summary |
| An agent or the session ends, or the session is killed | after | what it started with `af-serve` is stopped |

Each refusal says why. None is a reason to find a way round it.

A run counts as finished when a build has written `Status: SHIPPED` to its checkpoint, when the user has
moved on after a command that only reports, or after 12 hours with nothing happening in it. From then on
the plugin no longer says that a run is in progress. The checks stay on until the session ends.

## 6. Spending the user's money

Some calls cost money each time: an AI model, a paid data source, SMS, email, maps, a cloud build.

- **Before any loop, batch or test suite that makes them,** say how many calls it will make and what that
  costs, and get a yes to a cap. A yes to "about seven calls" is a yes to about seven.
- **Use a test key** with its own limit, never the live one. Without one, ask for it. A stand-in that
  answers from recorded replies is better still, and is what the automated tests use.
- **Count them** in `paid_calls` in the checkpoint, before each batch and not after. Print the count as it
  goes. At the cap, stop and ask.
- A retry is a call. Never retry a paid call in a loop.
