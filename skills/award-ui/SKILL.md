---
name: award-ui
description: |
  Drive an award's rules through the manager UI in a real browser: generate test cases from the award's own thresholds, seed a local stack, build each roster in the screen a manager actually uses, and check what the screen SHOWS against what the engine decided.
  The question no other award command asks.
argument-hint: "<AWARD_CODE> [seed: <n>] [count: <n>] [kinds: <rule,rule>]"
model: sonnet
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - TaskStop
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature — Award UI Verification

Checks that the SCREEN shows what the engine decided. Not whether the award is
modelled correctly — `award-verify` and `award-scenarios` own that, and a UI case
that also tried to judge the award would be a worse version of both and would
fail for reasons that have nothing to do with the browser.

The gap this closes is narrow and real: every other award command stops at the
engine. A breach the engine raises and the roster never renders is invisible to
all of them, and it is the only kind of defect a manager meets in person.

## The cases are generated, and that is the point

`npm run ui-cases` in the compliance service samples the award's rules and walks
each across its own threshold. The numbers come from the rules themselves —
`min_engagement` carries 3 hours, `max_daily_hours` carries 9 with an 11 hour
concession, the break table carries its bands — so an edge case is the award's
own figure, one minute under it, and one minute over. Where a threshold is not
derivable from a rule's parameters it emits the common case only and says so,
because an invented edge fails against correct behaviour.

Every case's expectation is DERIVED by running the engine, never written by
hand. That is what makes the comparison meaningful: the screen is checked
against the engine's actual answer for that exact roster, so a disagreement is a
UI defect by construction.

Seeded throughout. `seed: 4821` reproduces a run byte-for-byte, and a report
that names its seed is one somebody else can re-run.

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.


Every Bash call is a fresh shell: a variable, an `export` or a `source` from one call is gone in the next,
and only the working directory carries over. Nothing in this command may lean on one. Where a step needs a
value from an earlier one (the seed, the tenant, a process id), it is printed or written to a file and read
back, as the steps below do.

This command's step files are in `${CLAUDE_SKILL_DIR}/steps/`.

## Where things stand

Collected as this command loaded, for the folder it was started in. If the target repo is a
different folder, or something has changed since, run `af-context award <folder>` again and trust
that instead.

```!
af-context award 2>/dev/null || echo "(af-context did not run. Collect these facts in the first step.)"
```

## Steps

Read a step's file when that step starts, not before, and follow it to its end before opening the
next. After the conversation has been summarised, re-read the file for the step you are on before
doing anything else.

**`--steps`.** If the arguments are exactly `--steps`, print the table below and stop. Read nothing
else and run nothing.

| Step | What it does | File |
|------|--------------|------|
| 1 | The stack, and refusing to guess about it | `steps/01-stack.md` |
| 2 | Seed a tenant, from the award itself (local database only, STOP check) | `steps/02-seed.md` |
| 3 | Generate | `steps/03-generate-and-session.md` |
| 3.5 | Get an authenticated browser, without typing a password | `steps/03-generate-and-session.md` |
| 4 | Drive the browser, and get the truth from the same call the UI makes | `steps/04-drive.md` |
| 5 | Clean up, every time | `steps/05-cleanup-and-report.md` |
| 6 | Report | `steps/05-cleanup-and-report.md` |

## What this is not

It is a browser driving a seeded tenant, so it inherits everything about that
tenant: one employer, one award, two locations, and a cohort built to cover the
award's declared facts rather than to look like a real workforce. Nobody works a
pattern, nobody has history, and no two employees are related. It does not prove
the screen is right for an employer it has never seen.

And it cannot tell you the award is modelled correctly — by design. If a case
disagrees with the engine, the engine is the reference and the screen is what is
wrong. Where you doubt the engine itself, that is `/autofeature:award-verify` and
`/autofeature:award-scenarios`, and a clean run here says nothing about either.
