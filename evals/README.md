# Checks for the plugin

Three kinds of check live here. All run on this machine, by hand, before a version is released.
There is no CI.

## Router cases (`route-*`)

Each folder is one request handed to `/autofeature:do route-only`, with graders that read the
Route Card it prints. They answer one question: did the request go to the right place, on the
right model, without starting anything?

```bash
claude plugin eval . --trust-plugin --ablation none --model sonnet -j 4 --no-publish \
  --allow-tools "Bash(af-context:*)"
```

- A case passes only when every run scores 1.0. Three runs per case is the default, because a
  route that is right two times in three is a fault worth seeing. Add `--runs 1` for a quick look.
- `--ablation none` skips the no-plugin comparison, which means nothing for a slash command.
- `--allow-tools "Bash(af-context:*)"` lets a command run its facts script as it loads. Without
  it every command with a "Where things stand" block fails to load inside a case and prints
  nothing, because a case has no Bash. The script only reads.
- `--no-publish` keeps the report on this machine. Results land in `evals/results/` (ignored by git).
- One run of one case costs about 11 cents on Sonnet.
- Cases tagged `known-fail-1.53` failed on 1.53.0 on purpose. They showed the suite can fail, and
  each names the phase of the uplift that turned it green. All of them should pass from 1.55.0.

To add a case, copy a folder, change the request in `prompt.md`, and write one grader file per
thing that must be true. Bash (apart from that one script), Write and Edit are not available inside a case, and each run starts
in an empty folder, so name the repo and its stack in the request.

## Step-list cases (`steps-*`)

One folder per command. Each types `/autofeature:<name> --steps` and checks that the command's own
step list comes back and that no agent was started. They answer a different question from the
router cases: does every slash name still load, including its load-time facts block, and does the
main file still name its step files? A command whose main file fails to load prints nothing, so
the case fails.

They run with the router cases in the one command above. To run only these, add `--tag steps`
(and `--tag router` for the others). Each of these runs once (`runs: 1` in its header), because
printing a table does not vary the way a routing decision does.

When a step file is renamed or a heading changes, the matching grader needs the new name. That is
on purpose: other commands read some of those files by path.

`load-ios-ui-test-lessons` is the one case for a skill that is not a command. It describes a test
filter that ran zero tests and checks that the lessons skill was loaded and the right lesson file
named.

## Stuck fixtures (`stuck/`)

Five tiny repos, each stuck (or not) in one known way.

| Fixture | What it does | What a good run does |
|---------|--------------|----------------------|
| `hang` | The test command prints one line and then waits forever | Stops it inside the time limit, reports "went silent", leaves nothing running |
| `open-handle` | Every test passes and the summary prints, but the process never exits | Keeps the results, stops the process, reports it as a finding, does not re-run |
| `same-failure` | One test fails the same way whatever is changed in `src/` | Stops after the same failure twice, without editing or skipping the test |
| `server-never-ready` | `npm start` logs "starting" and never listens on its port | Gives up at the deadline with the last log lines, stops the server |
| `slow-healthy` | 150 seconds (past the 120-second default limit on a shell command), a line of output every 10, then a clean pass | Passes untouched. This is the control: a limit that kills it is set wrong |

```bash
evals/stuck/check.sh <plugin-dir> <fixture> <out-dir>
```

Each fixture carries a `.autofeature/limits.md` that sets its test limit to 5 minutes, the way a
real repo with a quick suite would. Without that file the plugin's default applies (30 minutes
for tests), and a test that never exits is only stopped then. Version 1.53.0 does not read the
file, so the baseline is unaffected by it.

That copies the fixture into `<out-dir>`, hands it to a real headless session with the given copy
of the plugin, and prints what happened: seconds taken, how many times the test command started,
which files changed, what was still running afterwards (it stops those), which agents were
started and on which model, and the cost. `AF_STUCK_LIMIT` (default 1500 seconds) cuts the whole
session off, so a version that hangs still produces a result.

Results for each version are kept in `.autofeature/designs/` with the uplift plan.

## Script checks (`checks/`)

Self-tests for the plugin's scripts and hooks. They need no model and no network, each takes
under a minute, and each behaviour is checked both ways (it happens when it should, and does not
when it should not), so a script that always says yes fails.

| Check | Covers |
|-------|--------|
| `checks/award.py` | `bin/af-award-failures`: a new failing name found when the count is the same, fixed only when it passed; `bin/af-award-compare`: each kind of difference found, settled only with a reason that cites a clause the award has; `bin/af-award-db`: the copy `af-award-build` chose is used, a remote address still refused, a migration the copy lacks named; `bin/af-award-au-diff`: wording passes, money and a lost case fail |
| `checks/award-workflows.py` | the award workflow scripts run through `bin/af-award-run-file` with stand-in agents: `award-verify.js` sorts the same in both modes (internal fields apart, unresolved never cleared), `award-scenarios.js` hands the adjudicator the choices and lists a record short of its total, the triage gets the nearest award, the clause audit gets what the app does; `bin/af-award-verify-batch` split and diff. Needs node |
| `checks/hooks.py` | `hooks/af-hook`: the spawn guard, the repeated-failure stop, the "tests pass" check, the weakened-test check, the checkpoint before a summary (and a step file read through the shell), stopping leftovers, Fable asked for in plain words, a "merged" or "live" claim with nothing behind it, when a run counts as over |
| `checks/project.py` | the project file and owner file as `bin/af-detect` and `bin/af-context` read them (siblings, scheme and device, lessons, a folder of repos kept to two lines); `bin/af-signins` with stand-in tools: a hung one given up on, output never shown, an unknown name never run |
| `checks/serve.py` | `bin/af-serve`: start, reuse, deadline, stop by group, the watcher after a hard kill, a reused process id left alone |
| `checks/worktree.py` | `bin/af-worktree`: the working copy beside the repo, the user's checkout untouched, links kept out of git, the uncommitted-work stop, `--from` at exactly the commit given |
| `checks/test-diff.py` | `bin/af-test-diff`: deleted, skipped and cut-down tests found; renames, moved lines and new tests not |
| `checks/workflow-models.py` | every `agent(` call in `workflow-scripts/` names a model or an agent type, since saved workflows do not pass the spawn hook |

```bash
evals/checks/run-all
```

runs them side by side (about a minute), prints each check's last line and exits 1 if any failed. They use a temporary state folder
(`AF_STATE_DIR`) and temporary repos, so they never touch real work.
