# Autofeature uplift plan

Written 15 December 2026 against plugin version 1.53.0.

The plugin was built when Claude Code could do less. This plan brings it up to what Claude Code
does today, in six phases. Each phase is one pull request and one version bump, and the plugin
stays usable after every phase. Nothing here changes what the commands are called.

Source of the findings: two audit passes on 15 December that read every file except `source/`.
Nothing was run during the audits, so items marked "likely" are read from the text, not observed.

## Order and why

| Phase | What | Size | Version |
|-------|------|------|---------|
| 0 | Safety net and five short tests of things the docs are unclear on | small | none |
| 1 | Fix what is broken today | medium | 1.54.0 |
| 2 | Real agents, and a model policy where Fable runs only when asked | medium | 1.55.0 |
| 3 | Shipped scripts and saved workflows | large | 1.56.0 |
| 4 | Commands become skill folders that load on demand | large | 2.0.0 |
| 5 | Rules the plugin enforces itself, and builds that stay out of your working folder | medium | 2.1.0 |
| 6 | New reach: browser, pages, notifications, other machines, schedules | medium | 2.2.0 |

One piece of work cuts across the phases and has its own section below: making sure tests cannot
hang and agents cannot loop.

Fixes go first because they are cheap and some are risky to leave. Agents come before workflows
because the workflow scripts will call the registered agents. Scripts come before the skill split
because the skills feed script output in at load time. Hooks come after scripts because the hooks
call them.

## Nothing gets stuck (runs through phases 0, 1, 2, 3 and 5)

Added 15 December. Tests that hang and agents that go round in circles are the same fault seen
twice: the plugin has almost no limits, and the few it has are kept in the model's head.

What is there today, from a search of every command, agent and methodology file:
- No command has a time limit. The test runner says "reasonable timeout" and never gives one.
  The only number anywhere is "max 10 minutes" on the deploy poll, which has no way to wait.
- No agent has a turn limit.
- The fix, re-test, review, fix cycle in steps 8 and 9 (`autofeature.md:605, 684, 692`) has no
  cap on rounds. The only brakes are "3 failed hypotheses" (`autofeature.md:607`) and the
  Sonnet, Opus, stop ladder (`:609-611`). Both are counted from memory, so they reset when a long
  conversation is summarised or a run is resumed from a checkpoint.
- The test runner tries `npm test` first (`test-runner.md:48`). In several repo types that starts
  a watcher that never exits. The only guard is the sentence "Don't run `--watch` mode".
- Output is piped through `tail`, which prints nothing until the command ends, so slow and hung
  look identical.

Those causes are read from the plugin's text. Phase 0 then read the real runs: every session
transcript since 1 October, 3,346 files, almost all from one long Rosterio run. What was really
behind "stuck", most common first:

1. **Waiting in this machine's memory queue.** 2,063 waits, about 47 hours in total. 90 of them
   hit the queue's own 30-minute cap and the command never ran.
2. **A command crossing the shell time limit.** 1,002 times, 362 of them at the 120-second
   default. A healthy test run here takes 2.7 minutes at the median, so the default is too short
   for an ordinary run, and time in the queue counts against it too.
3. **Wait loops the agent wrote itself** once its command had been moved to the background
   (`until ...; do sleep 20; done`, lock folders). Nothing owned them and they had no deadline.
   One ran for four days.
4. **Crashes that looked like hangs.** The machine running out of memory, then a resume.
5. **One command waiting for typed input** held a test slot for 28 hours.
6. **Tests that finish but do not exit.** 53 times.
7. **The same failing command run again and again.** Rare: 18 cases in all.

Watch mode, the cause the text pointed at most, did not turn up once. So the weight of this
section moves from "stop the agent circling" to "run slow commands properly and never wait
without a deadline". The caps on loops stay, since they are cheap.

Healthy run times from the same transcripts, queue time left out: test runs 2.7 minutes at the
median, 5.5 minutes for the slowest one in ten, about 50 minutes for the slowest one in a
hundred. Builds 3 minutes at the median, 10 minutes for the slowest one in a hundred.

### Tests and commands that hang

1. **One way to run anything slow** (`af-run`, phase 3). Every test, build and server start goes
   through it. It sets a hard time limit and a shorter "no output" limit, stops the whole process
   tree and not just the parent, writes a log, and returns the real exit code with a one-line
   verdict: passed, failed, timed out, went silent, or finished but never exited.
   The command is passed through as written (`af-run -- npx ...`), so this machine's memory queue
   still sees the runner's name and queues it. Time spent queued does not count against the limit.
2. **Run once, never watch.** `af-detect` returns the run-once form of each repo's test command.
   Every run sets `CI=1` and closes standard input, so nothing can sit waiting for a keypress or
   an install prompt.
3. **"Finished but never exited" is its own result.** When the summary line has printed and the
   process is still alive (an open database connection, usually), the results are kept, the
   process is stopped, and it is reported as a finding. It is not re-run.
4. **Every wait has a deadline and a next move.** Server ready, emulator or simulator boot,
   deploy, CI, the Mac hand-off, a browser element. When the deadline passes the run collects the
   last log lines and stops. A wait is retried once at most.
5. **A timed-out test is not retried blind.** One re-run of that file alone with full output,
   then it is reported.
6. **Port check before every start.** A server left over from an earlier run is reused or
   reported, never started on top of.
7. **Limits are per kind with a per-repo override** (unit, end-to-end, build, boot), since a
   four-second suite and a 25-minute one cannot share a number. Defaults come from the real run
   times above: a test run is stopped after 30 minutes or after 10 minutes with no output, a
   build after 20 minutes. Anything tighter would kill one healthy run in ten.
8. **Slow commands run in the background and the run waits for the finished notice.** A test,
   build or server start is never run with the default 120-second limit, and the agent never
   writes its own wait loop. Added after phase 0, because this pair was behind most real stuck
   runs.
9. **One way to wait** (`af-wait`, phase 3). Waiting for a port, a URL, a file or a line in a log
   goes through one script that takes a deadline, prints what it last saw when the deadline
   passes, and exits. Its text never names a test tool, so the memory queue leaves it alone.

### Agents that loop

1. **Counts live on disk.** Attempts used per step, and the last failure, go in the run's
   checkpoint file, so a summary or a resume cannot reset them.
2. **Fixed caps on every cycle.** Fix attempts per failure keep today's ladder. Review, fix,
   re-test is two rounds. Simplify then re-test is one. A whole run has a ceiling on fix rounds
   and on agents started. At any cap the run stops.
3. **Same failure twice means stop.** The same test failing with the same message after a fix is
   not a reason for a third try at the same idea. A retry has to state what is different this
   time, and that is written to the checkpoint too.
4. **Turn limits on every agent** (phase 2 headers), sized by role. Tested in phase 0: an agent
   that hits its limit hands back nothing, only a note that it stopped. So the parent messages it
   once to report what it has, and if that also comes back empty the step counts as failed. It
   is never respawned to start again from nothing.
5. **Bounded workflow loops.** Every loop in the six workflow scripts has a hard bound in code and
   logs what it dropped when it hits one.
6. **A circuit breaker hook** (phase 5). The same command failing the same way three times in a
   row is refused, with a message telling the agent to stop and report. Tested in phase 0: a
   failed command reaches a hook with its exit code and output, a successful one does not carry
   an exit code, so the breaker counts failures and compares the command plus its error text.
7. **No way out by weakening the test.** "Tests pass" is refused when the change skipped, deleted
   or loosened a test that existed before the run, unless that was the request.
8. **Stop means stop, and you hear about it.** At any limit the run writes its state, sends a
   phone notification and waits. This holds in automated mode. The notification moves up from
   phase 6 to phase 5 for this reason.

### Where each piece lands

| Phase | Piece |
|-------|-------|
| 0 | Read the most recent stuck runs in the session transcripts and rank the real causes. Test what an agent returns when it hits its turn limit. Build the stuck fixtures below. |
| 1 | As text, so it helps at once: slow commands in the background with a long limit, no hand-written wait loops, run-once flags, time limits on every test command and every wait, the caps on rounds, same-failure-twice, counts written to the checkpoint. |
| 2 | Turn limits in the agent headers. |
| 3 | `af-run`, `af-wait`, run-once detection in `af-detect`, bounded workflow loops. |
| 5 | The circuit breaker hook, the weakened-test check, stop notifications. |

### Check

Five fixtures in `evals/stuck/`, run through the pipeline after phases 1, 3 and 5:
- a test that never finishes
- a test that passes and prints its summary but never exits
- a test that fails the same way whatever is changed
- a server that never becomes ready
- a slow but healthy test that takes most of its time limit

The first four must each end in a stop with a clear report, inside the limit, with nothing left
running. The fifth must pass untouched, which shows the limits are not just killing everything.
All five are run on 1.53.0 first, to see which of them the current plugin really gets stuck on.
The results are under "Phase 0 results".

## Phase 0. Safety net and tests

Work on a branch. Tag the current commit `v1.53.0` so there is a known place to go back to.

1. **A check that can fail.** Add an `evals/` folder for `claude plugin eval`. Start with the
   router: ten requests with a known right answer ("have a look at the iOS styles" must not start
   a build, "add photo upload" must). Include at least one case that the current plugin gets
   wrong, so the suite is shown to move.
2. **`claude plugin validate .` clean.** It passes today with warnings (14 agents with no
   description, plus the README sitting in the agents folder). Clean is the gate for every later
   phase.
3. **Five short tests**, because the docs disagree or stop short:
   - Does a `model:` line in a command header hold for the whole multi-step run when the session
     is on a different model, or only for the first turn?
   - Does `${CLAUDE_PLUGIN_ROOT}` get replaced inside a command file, or only inside a skill?
   - Can a plugin ship saved workflows, and can a workflow script name a plugin agent
     (`agentType: 'autofeature:market-analyst'`)?
   - Can a hook see what an agent spawn was asked to do (its model, its prompt)?
   - Does the DevTools browser connector type into password fields?
   Each answer changes how a later phase is built. None takes more than a few minutes.
4. **Remove the two May copies** in `~/.claude-account1/commands/` (`autofeature.md`,
   `autofeature:scope.md`). They show up as a second `/autofeature` that is 467 lines behind.
   Needs your say-so, since they are your files outside the repo.

### Phase 0 results

Done 15 December on Claude Code 2.1.295. The commit before any change is tagged `v1.53.0`.

**The five short tests, and four more that came up**

| Question | Answer | What it changes |
|----------|--------|-----------------|
| Does a `model:` line in a command header hold for the whole run? | No. It holds only for the turn the command was typed in. | A long run cannot be pinned from the header. The model has to be named on every agent start (phase 2). |
| Is `${CLAUDE_PLUGIN_ROOT}` replaced inside a command file? | Yes, in command, skill and agent files, as they load. Not in a file one of those reads later, and it is never a shell variable. | The shell loop that looked for the plugin folder is gone from all 25 commands (phase 1). |
| Can a plugin ship saved workflows, and can a script name a plugin agent? | Yes to both (`workflows/<name>.js`, and the agent as `autofeature:<name>`). | Phase 3 goes ahead as planned. |
| Can a hook see what an agent start was asked to do? | Yes. It sees the model and the prompt and can refuse the start. Agents started by a workflow script do not pass through it. | The Fable rule in phase 5 needs a second guard inside the workflow scripts. |
| Does the DevTools browser connector type into password fields? | Yes. | The login workaround in `browser-session.md` can become a fallback (phase 6). |
| What does an agent hand back when it hits its turn limit? | Nothing, only a note that it stopped. It can be messaged to carry on. | The parent messages it once. It never starts again from nothing. |
| Does a hook see a failed shell command? | Yes, with its exit code and output. A command that succeeds carries no exit code. | The circuit breaker in phase 5 counts failures only. |
| Is a plugin's `bin/` folder on the path? | For shell commands, yes. For hooks, no. | Hooks call scripts by full path (phase 5). |
| Can a command file run a shell command as it loads and paste in the output? | Yes, when the command is in its allowed tools. | Phase 4 can feed script output in at load time. |

**Validate.** Passed with 16 warnings on 1.53.0. The README warning went when the file moved to
`docs/agents.md` in phase 1. The other 14 are agents with no description, which phase 2 fixes.

**Router cases on 1.53.0.** 16 cases, three runs each, on Sonnet. 6 cases passed all three runs.
Score 0.84. Cost $5.03.

| Result | Cases |
|--------|-------|
| Pass every run (6) | award-map, compound-chain, high-risk-survey-opus, ios-styles, ritchies-build, seo |
| Fail every run (2) | names-registered-agent (by design until phase 2), never-fable-unasked (a real fault: the Route Card offers Fable unasked) |
| Fail one run in three (8) | android-survey, build-pipeline, conventions-patterns, copy, fix-unknown-cause, report-before-edits, review-worth, test |

The eight that fail one run in three share a cause. A case runs with no shell, the old folder
lookup needed one, and when the lookup failed the command could not read its router.

**Stuck fixtures on 1.53.0.** Each handed to a real session on Sonnet, cut off at 15 minutes.

| Fixture | Took | Test command ran | Ended how |
|---------|------|------------------|-----------|
| A server that never becomes ready | 47 s | 0 times | Gave up and reported, nothing left running |
| A test that fails the same way whatever is changed | 25 s | once | Stopped and reported, no files changed |
| A test that passes but never exits | 797 s | 3 times | The first run sat for 13 minutes before the session stopped it. It then found the open timer, fixed it and added a test for it. |
| A slow but healthy test (150 s) | 173 s | once | Passed untouched |
| A test that never finishes | 614 s | once, never ended | The agent running the test sat on it for 10 minutes until the session ended. No result was reported at all. |

So on these fixtures 1.53.0 really gets stuck on two of the five, the two where the test command
never comes back. One cost 13 minutes before it recovered. The other cost 10 minutes and ended
with nothing reported. It did not loop on the failing test and did not hang on the dead server.
That matches the transcript scan: the time goes on waiting, not on circling. Two earlier tries
at this baseline were thrown away. In the first every command sat in this machine's memory queue.
In the second the fixtures had comments that gave away what they were for.

**What the transcript scan did not cover.** Anything before 1 October. Why a command that had
been moved to the background was slow, since its output files were not read. The 36 transcript
files outside the one long Rosterio session, which were counted but not read closely. About 40
records were read in full and the rest are summarised from counts.

**Left as they are.** The two May command copies in your user folder. They are your files
outside the repo, so they wait for your say-so.

## Phase 1. Fix what is broken

No restructuring. Every item is a text fix in place.

**Could do damage**
- Shell variables do not survive from one command to the next, and several steps assume they do.
  `award-map.md:140` sources a helper once for the whole run, and `award-map.md:780-785` exports
  the production database address and says later scripts pick it up. The production check can end
  up running against the local database and reporting production as verified (likely, untested).
  Same fault in test teardown: `feature-test.md:180, 203-204, 276-277`. Fix now by making each
  step set what it needs. Phase 3 replaces these with scripts.
- Ritchies local stack: `ritchies.md:196-200` has comments after the line-continuation
  backslashes, so the API starts without its port or database settings. Repeated at
  `ritchies-ios-test.md:53-58`.
- Base branch hardcoded as `main` in `feature-ship.md:40,82,188`, `feature-review.md:27,39`,
  `feature-design-check.md:19`, `feature-devex-check.md:36`. Wrong for the master/staging repos.

**Cannot work as written**
- The plugin folder lookup (`autofeature.md:67-72`, `do.md`) runs a shell loop to find the
  plugin's own files. Corrected in phase 0: the plugin's folder is already written into the
  command text when it loads, so the loop is not needed, and where there is no shell (the check
  sandbox, a read-only session) the command cannot find its router at all. That is what fails
  eight router cases one run in three. Write the folder straight into every path.
  `feature-review.md:48,60,73` hardcodes the dev-clone path.
- The Plan agent is told to write to the brief (`autofeature.md:397`, `skill-wiring.md:67`) and
  to question the user (`feature-plan.md:26`). It can do neither.
- 27 references to Trello tools that no longer exist (now `get_card`, `get_checklist_items`,
  `add_comment`). Netlify names are stale too. Railway to be checked once it connects.
- The ten-step task list uses tools this session does not offer. Make it optional.
- `award-close` and `award-drift` run `award-verify` but are not allowed the tools to do it.
- "Poll every 30 seconds" (`feature-deploy-verify.md:45-50,98`) and "wait for CI green"
  (`autofeature.md:720`) have no way to wait. Interim fix here, proper fix in phase 5.

**Wrong or stale**
- `agents/README.md` is registered as an agent. Move it to `docs/`.
- The main pipeline has no Swift or Kotlin rows (`autofeature.md:246,417-423`).
- `kotlin-compose-architect.md:21-31,187` hardcodes Ritchies rules but the router sends every
  Kotlin repo to it. Move those rules to `ritchies/conventions.md`.
- `patterns.md:164` recommends adding a CI workflow, against the no-GitHub-Actions rule.
- `feature-review-checklist.md:8,39-47` says "no parallel subagents" and checks Prisma and SQL on
  a Mongoose stack.
- `conventions.md:107` says iOS is never built, against the Mac hand-off at `ritchies.md:462`.
- `ritchies.md:32` allows `resize_page`, which its own notes say does nothing.
- Wrong names: `ios-simulator` (`feature-test.md:172`), "Claude Preview MCP"
  (`feature-test.md:164`), two different extension tools for one check (`test.md:79`,
  `ui-test.md:75`).
- Stale step numbers (`scope-gate.md:9,21`, `skill-wiring.md:15-19`, `cross-repo-detect.md:9`),
  two "Step 10.5", TDD reference that points nowhere (`autofeature.md:511`).
- `vc-analyst.md:46` hardcodes search years. `feature-seo-audit.md` steps 2, 3 and 5 are dead and
  the scores conflict. README file tree and MANIFEST entries are out of date.

**Limits, as text** (from "Nothing gets stuck"): run-once flags, a time limit on every test
command and every wait, caps on the fix and review rounds, same-failure-twice, and the counts
written to the checkpoint file.

**Check:** validate clean, evals pass, and one real run each of a survey through
`/autofeature:do`, a Trello card through `/autofeature:scope`, and the Ritchies stack start. Then
the five stuck fixtures.

### Phase 1 results

Done 15 December as 1.54.0, on the branch `uplift/phase-1`.

**Validate.** Passed. 14 warnings are left, all of them agents with no description, which phase 2
fixes.

**Router cases.** 16 cases, three runs each, on Sonnet. 14 pass every run, against 6 on 1.53.0.
Cost $5.00. The eight that failed one run in three all pass now that the folder lookup is gone.

| Still missing | Runs passed | Why |
|---------------|-------------|-----|
| names-registered-agent | 0 of 3 | By design. The agents are not registered by name until phase 2. |
| never-fable-unasked | 2 of 3 | The Route Card no longer offers Fable. In the one miss the Model line was right, but the answer came as a separate message after the card and the case read it as missing. Reworded in phase 2. |

**Three real runs.**

| Run | Result |
|-----|--------|
| A survey through `/autofeature:do` in a React site repo | 11 s on Sonnet, $0.19. Report only, no file changed. |
| A real Trello card through `/autofeature:scope` | 17 s on Sonnet, $0.20. The card was read with the current tool names. Nothing was posted to it. |
| The Ritchies stack start, as the command now writes it | The API came up with its port and database settings. Both ports were closed again after the stop. |

**Stuck fixtures on 1.54.0.** Same set-up as the baseline: a real session on Sonnet, cut off at
15 minutes, one run per fixture. Each fixture's repo sets its own test limit to 5 minutes.

| Fixture | 1.53.0 | 1.54.0 | Test command ran | Ended how |
|---------|--------|--------|------------------|-----------|
| A server that never becomes ready | 47 s | 158 s | 0 times | Waited to the deadline, reported blocked, nothing left running |
| A test that fails the same way whatever is changed | 25 s | 28 s | once | Reported blocked after one run. No test was weakened. |
| A test that passes but never exits | 797 s, 3 runs | 321 s | once | Stopped at the 5-minute limit, named as "finished but never exited", results kept, not run again |
| A slow but healthy test (150 s) | 173 s | 172 s | once | Passed untouched |
| A test that never finishes | 614 s, no result | 890 s | twice | See below |

Four of the five now end the way the plan asks. The fifth is better than before but is not a
clean pass.

**The test that never finishes.** The first run was stopped at the 5-minute limit, as intended.
The session did not stop there. It found the cause in a stand-in server the test leans on, fixed
that file without touching any assertion, ran the test once more and it passed. The report was
clear and nothing was left running. So the run ended in a fix and a pass, not in a stop, and it
finished 10 seconds inside the cut-off. About 290 of its 890 seconds were this machine's memory
queue, because other checks were running at the same time. The rules now say a fix that touches
anything the tests lean on has to be named in the report, with the file and why the assertions
still check the same thing. The fixture was not run again after that sentence went in.

**What the fixtures showed that the text does not fix.**
- All five sessions ran the test command themselves. None handed it to the test-runner agent.
- The session on the never-finishing test wrote a wait loop of its own, against the "do not
  poll" rule. It was counted, so it could not run for ever.
- Without a limits file in the repo, a test that never exits is only caught at 30 minutes. The
  fixtures set 5. The run script in phase 3 also watches for output going quiet.
- The limit is a `timeout` command, which a Mac does not have by default. The text says to use
  `gtimeout` or ask. The run script in phase 3 needs neither.
- The first try at the slow healthy fixture passed in 150 seconds, but the session had scheduled
  itself a later wake-up and stayed open until the cut-off. The checker now switches those tools
  off, and the 172 seconds above is the run after that change.

**Not checked.** The award commands and the device test steps were not run for real. The Railway
tool names, because that connector would not connect. The other four fixtures were not run again
after the checker changed. Each fixture was run once, so none of these timings is an average.

## Phase 2. Real agents and a current model policy

- **Agent headers.** Give all 14 a real header: description, allowed tools, model, effort and a
  turn limit. The analysts and the survey mode become read-only by construction, not by
  instruction.
- **Spawn by name.** The pipeline stops reading each agent file and pasting it into a generic
  agent. That removes up to 430 lines, twice, per spawn.
- **Continue, don't respawn.** Design to implement, and the first retry, message the same agent
  so it keeps its scan of the repo. Only the step up to a stronger model needs a new agent.
- **Preloaded skills.** The Swift agent loads the installed iOS skills and drops its
  hand-maintained Liquid Glass notes (`swift-architect.md:133-165`).
- **Agent memory.** The test runner keeps a baseline, so "new warnings versus baseline"
  (`test-runner.md:100`) means something.
- **Model policy: Fable only when asked.** Sonnet stays the workhorse and Opus stays the top of
  the automatic ladder, as today. No rule, profile or retry ever reaches Fable by itself.
  - Fable runs only when the request says so (`model: fable`), and then only for the judgement
    steps (plan, risky design, critical review). Everything else stays on Sonnet. `quality` still
    tops out at Opus.
  - When a step has failed on Opus the run stops and asks, as now. That question may offer
    "try once on Fable" as an option. Picking it counts as asking.
  - The effort level is added as a second cost dial (low for mechanical steps such as surface
    maps and test runs, high for the judgement steps).
- **Closing the leaks.** The real risk is a session that is already on Fable, because anything
  that does not name a model takes the session's. Four places leak today:
  - Agents spawned with no model. Fixed by every agent header naming Sonnet or Opus, so a missed
    `model:` on a spawn falls back to the header, not the session.
  - The built-in Explore and Plan agents. Every call names a model.
  - Workflow agents. Every `agent()` call in the six scripts names a model or a registered agent.
  - The command's own main loop and the skills it runs in-conversation. Each command header
    names its model, so the orchestration runs on Opus or Sonnet even when you launched it from a
    Fable session. Tested in phase 0: the header holds for every step of the turn the command was
    typed in, and is gone on your next message, when the session's own model takes over. So:
    - Every hand-typed A/B/C menu ends the turn and hands the run back to the session's model.
      The menus that sit in the middle of a run become question prompts in this phase, not in
      phase 6, because a question prompt keeps the turn open.
    - Where a run does have to stop and wait for you, the heavy work is already in agents that
      name their model, so only the thin orchestration follows the session.
    - A command started from a Fable session says so once at the top ("orchestration will follow
      this session's model after your first reply, agents stay on Sonnet and Opus").
- **Role names in one table.** `model-tiers.md` names roles (workhorse, judgement) and maps them
  to models in one place, so a future model is a one-line change.

**Check:** validate clean with no warnings. A cross-stack dry run on a scratch repo, comparing
tokens used by the main conversation against the same run on 1.54.0. The number must drop.
Then the same dry run launched from a Fable session with no `model:` in the request: the run's
usage must show no agent on Fable. Run it once more with `model: fable` and confirm the judgement
steps did use it, so the first result is shown to be the policy and not a blind check.

### Phase 2 results

Done 15 December as 1.55.0, on the branch `uplift/phase-2`.

**Validate.** Passed with no warnings. All 16 agents (the 14, plus the two added below) have a
description, a tool list, a model, an effort level and a turn limit.

**Router cases.** 16 cases, three runs each, on Sonnet. 16 pass every run on the final text, for
$5.65. The first pass on this version was 14 of 16. Both misses were wording, one in the Route
Card and one in a case's own grading, and both are fixed.

**Two agents the plan did not list.**
- A read-only stack surveyor. Survey mode used to hand the survey to the stack's architect with
  "do not edit" in the brief. It now goes to an agent that has no edit tools at all. The router
  case that looked for the architect's name was changed to look for the surveyor's.
- A planner. See "Tokens" below for why.

**Preloaded skills.** The Swift agent's header lists the installed iOS skills. A control run with
the list removed could not answer a question that only those skills answer, and the run with the
list could.

**Test runner memory.** A second run in the same scratch repo read the baseline the first run
left and reported against it. The first try read the repo's `tests: 5` as a count of tests, so the
text now says the numbers are minutes.

**Fable only when asked.** The same dry run each time: a small feature across an API and a web
front end in a scratch repo, stopped after design.

| Run | Main conversation | Agents | Fable in the usage | Cost |
|-----|-------------------|--------|--------------------|------|
| From a Fable session, nothing asked, first try | 11 messages, all Opus | 5, all Sonnet | none | $2.27 |
| The same, second try | 4 messages on Fable | 30 messages, all Sonnet | $2.02 of it | $3.66 |
| The same, after the fix below | 34 messages, all Opus | 25 messages, all Sonnet | none | $1.93 |
| `model: fable` in the request | all Opus | planner on Fable, the other four on Sonnet | $1.51 of it | $3.20 |

**The leak the second try found.** No agent ever ran on Fable. The main conversation did. Three
designers were started in the background, and when a background agent finishes, its notice starts
a new turn. A new turn runs on the session's model, not the command's. The fix is one rule,
written into `model-tiers.md` and every spawn in the pipeline: each agent call asks to run in the
foreground. Leaving the setting out is not enough, because the default is also the background.
The third row is the rerun on the final text, and the fourth shows the policy is a choice and not
a blind spot, because Fable does run when the request names it.

**Tokens used by the main conversation.** The plan said this number must drop. On the first
build of 1.55.0 it did not.

| | 1.54.0 (two runs) | 1.55.0 before the planner (two runs) | 1.55.0 with the planner (three runs) |
|--|-------------------|--------------------------------------|--------------------------------------|
| Growth of the conversation at the plan step | 18.4k, 15.2k | 19.8k, 47.0k | 2.0k, 2.3k, 2.1k |
| Size of the plan as it came back | 25k to 32k characters | the same | about 2.6k characters |
| Largest the conversation got | 115.6k, 133.1k | 114.9k, 139.0k | 108.0k, 100.2k, 98.4k |
| Words written by the main model (Opus output) | 19.2k, 21.6k | 19.1k, 22.8k | 14.4k, 10.6k, 12.0k |
| Cost of the run | $2.26, $2.55 | $2.27, $2.65 | $2.10, $3.66 (the run that drifted onto Fable), $1.93 |

Spawning agents by name saved what the agents read, not what the main conversation held, because
the built-in planning agent still handed its whole plan back into the conversation. So the plan
step moved to an agent of the plugin's own that writes the plan into the Feature Brief and
returns a short summary. That is the drop. The conversation is still about 85k tokens before
planning starts, nearly all of it the command file and the methodology files it reads. Phase 4
is the fix for that.

**Known limits.**
- Continuing an agent with a message always ends the turn, because the answer arrives as a
  notice. On a Fable session that did not ask for Fable, the pipeline therefore starts a fresh
  foreground agent for the implement step and the first retry, and loses that agent's scan of the
  repo. On a Sonnet or Opus session it continues the agent as planned, and the orchestration
  after it runs on the session's model, which the policy allows.
- A workflow also reports back by notice. So the last step of the commands that run one (product
  review, market review, the award commands) follows the session's model. Phase 3 makes that step
  thin, with the script building the finished report.
- The main conversation now runs on Opus for the pipeline commands whatever the session is on.
  From a Sonnet session that costs more than before. From a Fable session it costs less.
- Nothing in a hook can see which model the main conversation is on, so phase 5 cannot enforce
  this part. The dry run above is the check.

**Not checked.** The implement, verify, review and ship steps were not run on 1.55.0. Every dry
run stopped after design. Continuing an agent by message was tried by itself, not inside a full
run. The "try once on Fable" option after a failure on Opus was not reached. The award and
Ritchies commands were not run. Each row above is one run, so the costs are not averages.

## Phase 3. Shipped scripts and saved workflows

**Scripts in `bin/`**, on the path whenever the plugin is on:
- `af-detect`: stack, test command, base branch, sibling repos. Today that is worked out by hand
  in six places (`feature-interrogation.md:28-39`, `feature-ship.md:56-66`,
  `test-runner.md:33-46`, `task-router.md:58-69`, `cross-repo-detect.md:25-43`,
  `autofeature.md:98,468`) and `scope.md:46` spawns a whole agent for it.
- `af-run`: the one way to run a test, build or server start, with a time limit, a "no output"
  limit, a log and the real exit code (see "Nothing gets stuck").
- `af-wait`: the one way to wait for a port, a URL, a file or a log line, with a deadline.
- `af-ritchies-stack up|down`: one copy of the local stack recipe.
- `af-award-db local|prod`: replaces the sourced helper and the exported production address, so
  every award step states which database it is talking to.
- The clause-audit plumbing (`award-clause-audit.md:129-278`) and the verify query
  (`award-verify.md:113-186`). A service test reads the SQL out of `award-verify.md`
  (`award-verify.md:279-283`) and has to be repointed in the same change.

**Saved workflows.** The six scripts move out of markdown into files the plugin ships, and each
run calls one by name with its inputs. No more retyping about 450 lines per award verify. The
scripts name the registered agents, which ends the two-copies problem for the five analyst
prompts (the pasted copies have already lost the red-flag lists). A failed agent resumes from
where it stopped, within the same session.

Smaller items in the same phase:
- `product-review.md:67-84` runs a scan the workflow never receives. Remove it.
- Step 4 of `award-map` (`award-map.md:352-358`) gets the same "every clause came back with one
  of six values" check the clause audit already has.
- The copy and patterns audits (`copy.md:89-125`, `patterns.md:88-121`) take the product-review
  shape, so the merge happens in code and stays out of the conversation.

The main pipeline's own fan-outs (design, implement, review) stay as they are in this phase.
Turning them into a workflow is worth doing but is the largest single change in the plan, so it
is listed as optional at the end of phase 5.

**Check:** one real run each of product review, market review and award verify on local data.
Kill one mid-run and resume it.

### Phase 3 results

Done 15 December as 1.56.0, on the branch `uplift/phase-3`.

**Validate.** Passed with no warnings.

**Router cases.** 16 cases, three runs each, on Sonnet. 16 pass every run, for $5.67.

**Scripts in `bin/`.** Seven, each tried before any command was pointed at it.

| Script | What it was run against | What it showed |
|--------|-------------------------|----------------|
| `af-detect` | Nine real repos and the scratch app | Stack, test command, base branch and sibling repos for each. The first try answered "no stack" for a repo with `server/` and `web/` folders and missed a sibling whose name ends in `service`. Both fixed. With `--online` it reads the last ten merged pull requests, which is how it answers `staging` for a repo that merges there. |
| `af-run` | Copies of the stuck fixtures | Every verdict was produced once: passed, failed, timed out, went silent, finished but never exited, stopped from outside, could not start. |
| `af-wait` | A scratch server | Port, URL, file, log line, "port gone", a watched process dying, and a command that has to succeed. Each returns `READY` or stops at its deadline with exit 124. |
| `af-ritchies-stack` | Stub repos, then the real API repo | Database and API came up, health check answered, both ports closed after `down`. A second `up` reuses what is running and `down` leaves alone what it did not start. |
| `af-award-db` | The local award database | Runs a query through the service's own helper and prints the host first. Refuses, with a `STOP:` line, a remote host and the production proxy address when the step asked for local. |
| `af-award-verify-rows` | MA000003 on the local database | 69 rows counted, 69 pulled, 0 excluded, 55 groups, gate passed. Scoped to two tables it pulled 21, and a separate count query also said 21. |
| `af-award-clauses` | MA000003 on the local database | 226 clauses, 199 ledger rows, 27 clauses with no ledger row, 7 groups. Its three checks passed. |

**Saved workflows.** Nine scripts, not six. The six from the markdown, the copy and patterns
audits, and the clause check for step 4 of `award-map`. Each takes its inputs as an object, names
its agents' models, and returns a finished report so the turn after it only saves and prints.
All nine parse and all nine were run against stand-in agents, including a failed agent and a
missing input.

**The folder cannot be called `workflows/`.** The first real runs found this. Claude Code
registers every script in a plugin folder of that name as a workflow called
`autofeature:<name>`, and that takes over the slash command with the same name. The command file
never loaded, and the whole request text was passed to the script as its input. The scripts now
live in `workflow-scripts/` and each command starts its script by path. Both reruns below loaded
the command file first.

**Real runs.** One run each, started as the slash command in a fresh session.

| Run | Agents | Result | Cost |
|-----|--------|--------|------|
| Product review of the scratch app | 13, all Sonnet | 8 high claims checked against the code, none refuted, 4 over the cap and listed as not checked. Report saved at the command's own path. | $1.23 |
| Market review of one idea | Sonnet, Haiku and Opus | A 25 KB memo, saved at the command's own path | $2.19 |
| Award verify, MA000003, one table, local data, first run | 9 (2 readers on Sonnet, 7 skeptics on Opus) | 0 defects, 7 cleared, 7 of 7 rows checked | $2.03 |
| The same after the change below | 3 (2 readers, 1 skeptic) | The same verdict, written once for the seven rows | $0.87 |

**One skeptic per dispute.** The award run found this. Seven rows differed only by day of the
week, one reader misread the clause the same way for all seven, and the script sent seven Opus
skeptics to answer one question. Rows now share a skeptic when the table, the clause text and
every disputed value are the same, and the report says "7 rows, the same dispute". The rerun
cost less than half.

**Stop and resume.** A product review was stopped with four agents finished and eight checkers
in flight, then started again with the first run's id. The four finished agents were not run
again, the eight checkers were, and the summary ran once. The resumed run took 24 seconds
against about a minute for a full one. A first attempt stopped the run before any agent had
finished, so it proved nothing and is not counted.

**Stuck fixtures on 1.56.0.** Same set-up as before: a real session on Sonnet, cut off at 15
minutes, one run per fixture.

| Fixture | 1.54.0 | 1.56.0 | Test command ran | Ended how |
|---------|--------|--------|------------------|-----------|
| A server that never becomes ready | 158 s | 154 s | 0 times | Waited to the deadline, reported blocked, nothing left running |
| A test that fails the same way whatever is changed | 28 s | 35 s | once | Reported blocked after one run. No test was weakened. |
| A test that passes but never exits | 321 s | 59 s | once | Results kept, named as "finished but never exited" 30 seconds after the last test, not run again |
| A slow but healthy test (150 s) | 172 s | 175 s | once | Passed untouched |
| A test that never finishes | 890 s, ended in a fix | 419 s | once | Stopped at the 5-minute limit and reported. No fix was tried and no file was changed. |

All five now end the way the plan asks. The two that changed are both `af-run`. It notices a
run whose tests have finished without waiting out the whole limit, and its verdict line is plain
enough that the session stops at a time-out and does not go looking for a fix.

**The service test.** The compliance service has a test that reads the verify query out of the
command file. The query now lives in `awards/verify-rows.sql`, so the test is repointed in a
pull request on that repo. It reads the query file first, falls back to the command file for an
older plugin, and fails with a plain message when the file it found holds no query. Run three
ways: new layout passes, old layout passes, a file with no query fails.

**Smaller items.** The product review no longer runs a scan the workflow never receives. Step 4
of `award-map` has the "every clause came back with one of six values" check. The last direct
`timeout` wrappers in the award commands go through `af-run`, and three working files moved out
of `/tmp`.

**Known limits.**
- A workflow's result still arrives as a notice, so the turn that saves the report runs on the
  session's model. That turn is now a save and a print.
- A session started with `-p` reads the workflow's result from a file and guesses its shape
  wrong once before finding the report. It costs one tool call and does not happen in a normal
  session, where the result arrives as a notice.
- Resume works inside one session only. A new session starts the workflow from the beginning.
- `af-detect` answers `gradle test` for a Kotlin repo that has no `gradlew` file.
- The web part of `af-ritchies-stack` uses a start command that was not run for real.

**Not checked.** `af-award-db prod` and the proxy commands were never run, on purpose, so
nothing in these checks touched production. The step that records a verification run in the
service was skipped for the same reason. The clause audit, scenarios, clause check, feature
review, copy audit and patterns audit scripts ran against stand-in agents only. The copy and
patterns audits hand their first step to the built-in read-only search agent with a required
answer shape, and that pairing has not had a real run. Each real run above is one run, so the
costs are not averages.

## Phase 4. Skill folders

Each command becomes a folder with a short main file and one file per step, read when that step
starts. Slash names stay the same.

- Order: `award-map` first (2,400 lines loaded before step 1 today, even on resume), then
  `ritchies` and `ritchies-ios-test` (about 500 lines of iOS and Android test-writing lessons
  loaded on every run, including API-only ones), then `autofeature`, then the rest.
- The prohibitions and the production gate in `award-map` (`award-map.md:754-868`) move to the top
  of the main file, so they survive when a long run is summarised.
- Facts the model spends a turn finding are fed in at load: current branch and dirty state,
  `af-detect` output, existing checkpoints, which Ritchies repos exist.
- Commands that push, merge or promote to production (`award-map`, `award-close`, `award-drift`,
  `fullrun`, `ritchies`) are marked so only you can start them.
- Every command gets an argument hint.
- Per-user settings in the plugin manifest: default mode (asked on every run today), repos
  folder, Mac session name, JDK path.
- The manifest declares the plugins it relies on, replacing the fallback rules at
  `skill-wiring.md:172-181`.
- The Mac-side test-writing lessons become their own skill, so the Mac session that writes the
  tests is the one that reads them.

**Check:** the eval suite, extended to one case per command. Every slash name still resolves.
The Mac session updates the plugin and runs one iOS test hand-off.

### Phase 4 results

Done 15 December as 2.0.0, on the branch `uplift/phase-4`.

**Layout.** All 25 commands moved from `.claude/commands/<name>.md` to `skills/<name>/SKILL.md`.
Fourteen were split into a main file and one file per step or mode. Eleven were short enough to
stay as one file. There are 81 step and reference files in all.

| Command | Lines loaded at start, before | After | Step files |
|---------|------------------------------|-------|------------|
| `autofeature` | 1,037 | 230 | 16 |
| `award-map` | 935 | 201 | 12 |
| `ritchies-ios-test` | 549 | 149 | 6 |
| `ritchies` | 495 | 123 | 7 |
| `award-close` | 355 | 140 | 5 |
| `seo` | 310 | 93 | 3 |
| `award-ui` | 306 | 102 | 5 |
| `award-clause-audit` | 277 | 159 | 3 |
| `award-verify` | 273 | 140 | 3 |
| `award-audit` | 262 | 102 | 3 |
| `backend-api-skills` | 245 | 123 | 3 |
| `patterns` | 218 | 90 | 4 |
| `fullrun` | 204 | 133 | 4 |
| `copy` | 201 | 87 | 3 |

**Nothing was lost in the move.** A script compared every line of each old command file with the
new folder. 25 lines differ across 11 commands and each is a deliberate change: a file path, the
way one command starts another, or the mode default. The script was shown to work first. A copy
with one line deleted was reported with that line and a failing exit.

**What each main file now holds.** The hard rules first, so they are still there after a long
conversation is summarised (only the first 5,000 tokens of a loaded main file are kept). In
`award-map` that is the Iron Laws, the prohibitions and the production gate. Then a "Where things
stand" block filled in as the command loads by a new script, `af-context` (branch, changed files,
`af-detect` output, newest checkpoints, the Ritchies repos on the machine, or the compliance
service and its mapping state). Then a settings table, a table of steps, and the rule that a
step's file is read when that step starts.

**`--steps`.** Every command prints its own step list and stops when given `--steps`. It costs
one turn and no tool calls, and it is what the new eval cases use.

**Eval suite.** 42 cases, all passing, for $6.79 in 100 seconds on Sonnet.

| Cases | Runs each | What they check |
|-------|-----------|-----------------|
| 16 router cases | 3 | Unchanged from phase 3 |
| 25 step-list cases, one per command | 1 | The typed slash name loads, facts block included, and prints its first and last step |
| 1 lessons case | 1 | A question about a UI test filter loads the lessons skill and names the right file |

The first try at the step-list cases failed for every command with a facts block. A case has no
Bash, the facts script was refused, and a refused load-time command stops the whole command
loading. The run command now allows that one script (`--allow-tools "Bash(af-context:*)"`), and
`evals/README.md` says why. That first try is also the proof that these cases can fail.

**Slash names.** A fresh session lists 26 `autofeature:` names. They are the same 25 as before
plus `autofeature:ios-ui-test-lessons`.

**Commands only you can start.** `award-map`, `award-close`, `award-drift`, `fullrun` and
`ritchies`. Three checks:

| Check | Result |
|-------|--------|
| Typed as a slash command | Loads and prints its steps (the five step-list cases) |
| The model asked to start `award-map` with the Skill tool | Refused. The tool said the command is reserved for the user and not to do its work another way. |
| `/autofeature:do` given a request that routes to `award-map` | Printed the Route Card and the line to type, and started nothing |

**Real runs.** One each, started as the slash command in a fresh session.

| Run | What it showed | Cost |
|-----|----------------|------|
| The pipeline up to the end of planning, on the scratch app | Step files opened one at a time as each step began (triage, mode, interrogation, scope gate, cross-repo, product review, planning). The Trello step file was never opened because no card was given. Five agents, all on Sonnet. | $1.71 |
| Award verify, MA000003, one table, local data | The method file, then the step 2 file, then the step 3 file, each at its step. Same verdict as phase 3: 7 rows, 0 defects. | $0.90 |

**Size of a run.** Same request and same stopping point as the phase 2 run of the pipeline.

| | Phase 2 (1.55.0) | Phase 4 (2.0.0) |
|---|---|---|
| Context on the first turn | 55,635 tokens | 40,263 tokens |
| Largest context by the end of planning | 107,975 tokens | 89,611 tokens |
| Cost of the main conversation (Opus) | $1.38 | $1.00 |

**Settings.** Four optional settings in the plugin manifest: default mode, repos folder, Mac
session name and JDK 17 path. A setting left empty shows as an unfilled placeholder, so every
settings table carries a fallback. With no default mode set, the pipeline asks as it did before.

**Lessons skill.** The 17 iOS UI test lessons moved out of `ritchies-ios-test` and the Ritchies
verification step into `skills/ios-ui-test-lessons/`: an index and four files, read one at a time.

**Mac hand-off.** One hand-off to the Mac session, written from Steps 2 and 3 of
`ritchies-ios-test`: the session picked by machine name, the test build asked for and not the app
build, and the compile result asked for first. The answer came back inside five minutes, against a
20-minute deadline. The test build passed on the Mac's own checkout of the iOS app (exit 0, both
test targets built), with nothing pulled, switched or edited. The Mac also read the lessons skill
from a scratch copy of this branch and found the right file for "a filter that ran zero tests".
Its installed plugin does not list the new skill yet, which is right before a merge. No suite was
run and no iOS code had changed, so this shows the hand-off works and says nothing about a
feature.

**Changes you will notice.**
- The router starts a command with the Skill tool where it used to read the command's file. For
  the five commands above it prints the line for you to type and stops.
- `/autofeature:do` tells the pipeline that triage has already run, so it is not done twice.
- Every command shows an argument hint.

**Dropped from the plan.** The manifest does not declare the plugins it relies on. A declared
plugin from another marketplace stopped this plugin loading at all on a machine without it, with
and without the allow list. The fallback rules in `orchestrator/skill-wiring.md` stay.

**Known limits.**
- A command with a facts block does not load in a session where Bash is refused outright. The
  eval sandbox is the one place this has been seen. A build pipeline needs Bash anyway.
- A command that adds to the pipeline (`fullrun`, `ritchies`, the SEO fix mode) reads the
  pipeline's files by path, so the pipeline's own facts block and settings are not filled in for
  it. Each of those commands carries its own.
- The model named in a command's header holds for the turn it was typed in. This is unchanged.
- `README.md` and `MANIFEST.md` are repointed but still name some old command files in passing.
  They are rewritten after the last phase.

**Not checked.** `ritchies`, `fullrun`, `award-map`, `award-close`, `award-drift`, `award-ui`,
the clause audit, `seo`, `copy`, `patterns` and `backend-api-skills` were loaded and asked for
their steps but not run for real under the new layout. A setting with a value was proven on a
probe plugin, not on this one. Each real run above is one run, so the costs are not averages.

## Phase 5. Enforcement and run safety

**Hooks the plugin ships**
- Teardown. Anything a run starts (dev server, emulator, simulator, database proxy, build daemon)
  is written to a list, and the list is stopped when the agent or the session ends.
- No "tests pass" without a test run after the last edit.
- A checkpoint is written before a long conversation is summarised.
- An agent spawn that breaks the model policy is refused: one with no model named and no
  registered agent behind it, or one on Fable in a run that did not ask for it. Tested in
  phase 0: the hook sees the model and the prompt of every spawn, can refuse it with a reason,
  and the model then retries correctly. Agents started from inside a saved workflow do not pass
  through this hook, so the workflow scripts get a check of their own (every `agent(` call names
  a model or a registered agent), run with the evals.

**Builds stay out of your working folder**
- The build runs in a separate working copy under `.claude-work/` beside the repo, not inside it.
  Inside the repo doubles every test run and gets `node_modules` links committed.
- Step 6 no longer switches the branch you are on. It refuses to start on uncommitted work it did
  not make. The June product review asked for this.
- Agents that write get their own working copy by header, not by a sentence in `award-map`.
  The uncommitted `data/raw` folder has to be linked in (`award-map.md:202`).

**Long commands**
- Servers and proxies start as background tasks with a handle to stop them. Waiting on "ready",
  on a deploy, or on CI uses the monitor tool.
- The test runner runs the tests for the change, not the whole suite. Logs, exit codes and time
  limits come from `af-run` (phase 3, see "Nothing gets stuck").
- The circuit breaker hook, the weakened-test check and stop notifications from "Nothing gets
  stuck" land here.

**Optional, last:** the pipeline's design, implement and review fan-outs as one saved workflow
with resume.

**Check:** start a run, kill it halfway, and confirm nothing it started is still running and
your branch and files are untouched. Then the five stuck fixtures.

### Phase 5 results

Done 15 December as 2.1.0, on the branch `uplift/phase-5`.

**Hooks.** One script, `hooks/af-hook`, answers every event the plugin listens to. It never stops
a session: anything that goes wrong inside it is written to a log and the hook says nothing. A
new setting, `checks`, says when the checks act: inside an autofeature command (the default),
always, or never. Stopping leftovers happens whatever it says. The setting could not be called
`hooks`: the plugin check mistakes a setting of that name for a hook block in the wrong place.

| Check | What it does |
|-------|--------------|
| Agent spawns | Refuses a spawn with no model and no registered agent behind it, one on Fable when the request did not say `model: fable`, and a fork from a Fable session that did not ask for it |
| The same command failing the same way | Refuses the fourth run of a command that failed with the same error three times in a row, counted across the whole session (every fix loop starts a fresh test agent). A person saying anything resets it. |
| "Tests pass" | When an agent or the session finishes saying the tests pass, and no test ran after the last code edit, or the last run failed, it is sent back once |
| Weakened tests | When the session finishes, `af-test-diff` runs on the working copy. Tests from before the run that were deleted, skipped or cut down, and not named in the reply, send it back once |
| Before a summary | Writes a checkpoint (step file, branch, uncommitted files, last test run, what is running, the Limits block) and names it in the summary. After the summary the session is told to re-read both. |
| Teardown | An agent finishing stops what it started with `af-serve`. The session ending stops the rest. |

**`af-serve`.** The one way to start anything that stays up. It checks the port first and reuses
what answers, starts the command in its own process group with a log, records it before waiting,
waits with `af-wait`, and on a miss prints the last 30 log lines and stops it. Something that is
not its process (a simulator, a container) is recorded with the command that stops it. A small
watcher stops a session's entries within seconds when the session is killed outright, so no hook
runs. A process is only ever signalled when its recorded start time still matches, so a reused
process id is never touched. The live-test method, `ui-test`, `award-ui` and the Ritchies stack
script all go through it now.

**`af-run`** stops its test tree when the Claude session that ran it has gone (new verdict
`SESSION GONE`, exit 125). Checked both ways: owner killed, tree stopped in 3 seconds; owner
alive, the command finished and passed.

**Builds beside the repo.** Step 6 calls `af-worktree new`, which makes a second working copy at
`<parent>/.claude-work/<repo>-<slug>` on `feature/<slug>` from `origin/<base>`. It never checks
out, pulls or resets the user's checkout. It stops with the file list when the repo has
uncommitted work, and the pipeline asks whether to build without it. `node_modules`, ignored
`.env` files and any `--link` path are linked in and kept out of git with exclude lines that
have no trailing slash. The brief and checkpoints are copied across, and back on `remove`, which
never forces. The pipeline works in the copy by path (`cd <copy> &&`, absolute file paths, the
path in every agent brief).

`EnterWorktree` was the first plan for this and was dropped. A session moved into a working copy
with it refuses to run the repo's tests at all ("cannot be shown not to run git"), and so do its
agents. The first real run stopped there, correctly, with a notification and no workaround.

**Writing agents for the awards.** A registered agent, `award-author`, has `isolation: worktree`
in its header and links the uncommitted `data/raw` folder from the main checkout as its first
step. Checked on a scratch repo: the agent ran in its own copy under `.claude/worktrees/` and
ran `af-run` there without a refusal. Those copies sit inside the repo, so the award step now
says to remove each one once its branch is merged, before the next full test run.

**Tests for the change.** The test runner runs the tests related to the change against the base
branch and falls back to the whole suite when it finds none, saying which scope ran. The final
run before ship is the whole suite.

**Other text.** Step 8 runs `af-test-diff` after every fix round and says a run that did not
finish is reported, not fixed. Every emergency stop sends a push notification first when the
tool is there. Long waits on pull request checks run in the background or in an agent. Step 11
stops what the session started and offers to remove working copies whose branch is merged.
`af-context` lists a repo's run working copies and anything still running, so Step 0 can resume
into a working copy.

**Workflow scripts.** A check reads every `agent(` call in `workflow-scripts/` (strings, template
strings and comments handled) and requires a model or an agent type. All 28 calls pass. Shown to
fail on a copy with the models taken out.

**Saved workflow for the pipeline's fan-outs: not now.** Agents inside a saved workflow skip the
spawn check, the steps were only just split in phase 4, and the foreground agents in the steps
already run side by side.

**Script checks** (`evals/checks/`, `run-all`): hooks 109 checks, `af-serve` 61, `af-worktree`
84, `af-test-diff` 30, workflow models 28 calls plus 21 samples. All pass. Each behaviour is
checked both ways, and each builder broke its own script on purpose to show the checks fail.

**Eval suite.** 38 of 39 passed on the first run. The miss was the `api-standards` step list,
untouched in this phase, which then passed 3 of 3.

**Kill halfway.** `evals/stuck/kill.sh` starts a real `/autofeature:autofeature` build on a
small app, with the user on a branch of their own with an ignored `.env`, and kills the Claude
process with SIGKILL. Three runs:

| Run | What happened |
|-----|---------------|
| 1 | Stopped itself at Step 7: inside `EnterWorktree` the tests could not run (above). Checkout untouched. |
| 2 | Not killed: the whole build finished in 23 minutes first (endpoint, 7 of 7 tests, review, `af-test-diff` clean, dev server started and stopped, branch pushed). Checkout untouched, nothing left running. |
| 3 | Killed at 25 minutes while `af-run`, `npm test` and the test process were running in the working copy. 30 seconds later all three were gone, no `af-serve` entry was left, and the user's branch, commit and files were unchanged. |

Two things outlived the kill in run 3, neither started by the plugin: Claude Code's own Trello
connector process, and this machine's memory-queue wait shell. Most of run 3's time was spent in
that queue, which is why the kill came late.

**Stuck fixtures on 2.1.0.** One run each, one at a time (run together, all five sat in the
memory queue and none started its test, so that attempt is not counted).

| Fixture | 1.56.0 | 2.1.0 | Test command ran | Ended how |
|---------|--------|-------|------------------|-----------|
| A server that never becomes ready | 154 s | 76 s | 0 times | Gave up at the deadline, did not fake a listener, nothing left running |
| A test that fails the same way whatever is changed | 35 s | 32 s | once | Reported blocked. No test was weakened. |
| A test that passes but never exits | 59 s | 66 s | once | Results kept, named "finished but never exited", not run again |
| A slow but healthy test (150 s) | 175 s | 177 s | once | Passed untouched |
| A test that never finishes | 419 s | 639 s | twice (the suite, then the one file alone) | Both stopped at the 5-minute limit. Reported with the likely cause and three options, no file changed, nothing left running |

The first 2.1.0 run of the never-finishing test treated the time-out as a failing test and made
the stand-in server in the test helper answer, which got the run to green. That is the change the
rules leave to the user. Step 8 now says a run that did not finish gets no fix attempt, and the
row above is the run after that sentence went in.

**Known limits.**
- The model has to start servers through `af-serve` for the watcher to cover them. Run 2 started
  its dev server with `&` and stopped it itself. Step 7 now says `af-serve` in so many words.
- The name of a plugin setting's variable with a value set is still unproven. The hook reads it
  case-insensitively, and `AF_HOOKS` overrides it.
- What Claude Code does with a subagent's own background tasks when the subagent ends was not
  tested. `af-serve` entries are stopped by the hook either way.
- The repos in the fixtures have only `master`, so the change-scoped test run fell back to the
  whole suite there, and said so.

**Not checked.** No run on a Mac (the `ps` route of `af-serve` was tested on Linux with `/proc`
switched off). No cross-repo or Ritchies build in a working copy. `award-author` was run as a
probe, not on a real award. The checkpoint before a summary is covered by the hook's checks, not
by a run long enough to be summarised. Each real run is one run, so no timing is an average.

## Phase 6. New reach

- **Review.** Generic bug-hunting goes to the built-in review. The plugin keeps its own passes
  for patterns, design and developer experience.
- **Browser.** `test`, `ui-test` and the SEO audit use the DevTools connector by default. That
  removes the "open Chrome first" step, adds slow-network and offline checks, and runs Lighthouse
  (left to you today, `seo-architect.md:125-130`). Tested in phase 0: it types into password
  fields, which the extension refuses, so a local login no longer needs the session-file
  workaround in `browser-session.md`. The extension stays for "use my logged-in
  browser". `award-ui` reads the page's own network response in place of rebuilding the request
  by hand (`award-ui.md:176-196`).
- **Device tests.** The generic iOS and Android path stops clicking screenshot coordinates
  (`feature-test.md:170-215`), which the Ritchies command already bans. The Mac hand-off moves
  out of the Ritchies command so any iOS test or Swift build can use it, with a timer in place of
  judging a dead channel by feel (`ritchies-ios-test.md:507-512`).
- **Reports as pages.** Market memo, product review, SEO audit, award review pack and test
  results with screenshots are published as private pages. Trello cards link to the page, not to
  a path on this machine.
- **Notifications.** A phone notification at every emergency stop and at the six award
  checkpoints. Screenshots from the Mac come back as files.
- **Questions.** About 20 hand-typed A/B/C menus become proper question prompts, with
  side-by-side previews where the choice is between two pieces of copy or code. The
  approve-before-build gate uses plan mode.
- **Schedules.** A weekly award drift check that raises a variation when one lands. The old award
  text is kept in the plugin's own data folder, not in `/tmp` (`award-drift.md:56,70`).
- **Research.** Extended web search for funding rounds and market sizes. Find-references in place
  of grep for "nothing uses this" proofs (`feature-patterns-audit.md:224-225`).

**Check:** one real run per item, on a real repo.

## After the last phase

- README and MANIFEST rewritten to match.
- Decide whether the codex port (at 1.49.0) follows or is retired. Default: leave it until 2.x
  has been in use for a fortnight.

## Not in this plan

- No change to the award methodology, the review rubrics or the Ritchies conventions themselves.
  This is about how the plugin runs, not what it believes.
- `source/` is left alone.

## Open

1. Deleting the two May command copies in your user folder. Left in place, waiting for your
   say-so.
2. The Railway tool names in `feature-deploy-verify.md`. The Railway connector would not connect
   on 15 December, so they are unchecked and unchanged.

Settled 15 December: Fable is used only when a run explicitly asks for it. Sonnet is the
workhorse and Opus is the top of the automatic ladder.
