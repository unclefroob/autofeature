# Checks for the plugin

Two kinds of check live here. Both run on this machine, by hand, before a version is released.
There is no CI.

## Router cases (`route-*`)

Each folder is one request handed to `/autofeature:do route-only`, with graders that read the
Route Card it prints. They answer one question: did the request go to the right place, on the
right model, without starting anything?

```bash
claude plugin eval . --trust-plugin --ablation none --model sonnet -j 4 --no-publish
```

- A case passes only when every run scores 1.0. Three runs per case is the default, because a
  route that is right two times in three is a fault worth seeing. Add `--runs 1` for a quick look.
- `--ablation none` skips the no-plugin comparison, which means nothing for a slash command.
- `--no-publish` keeps the report on this machine. Results land in `evals/results/` (ignored by git).
- One run of one case costs about 11 cents on Sonnet.
- Cases tagged `known-fail-1.53` failed on 1.53.0 on purpose. They showed the suite can fail, and
  each names the phase of the uplift that turned it green. All of them should pass from 1.55.0.

To add a case, copy a folder, change the request in `prompt.md`, and write one grader file per
thing that must be true. Bash, Write and Edit are not available inside a case, and each run starts
in an empty folder, so name the repo and its stack in the request.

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
