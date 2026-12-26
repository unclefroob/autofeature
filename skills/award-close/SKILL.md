---
name: award-close
description: |
  Drive an already-mapped award's `Pending:` backlog to zero — one command, resumable, ordered by which gaps under-pay rather than by clause number.
  For an award that has been read (its enumeration transcribed, its coverage ledger written) but not built. `award-map` maps an award nobody has read; this finishes one somebody has.
argument-hint: "<AWARD_CODE> [clauses: 20,10,17] [mode:checkpoint|automated]"
model: opus
disable-model-invocation: true
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Grep
  - Glob
  - AskUserQuestion
  - Agent
  - Skill
  - Workflow
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature — Close an Award's Backlog

`award-map` answers "what does this award say". `award-audit` answers "does the
ledger say what it means". Neither builds anything. This one does: it takes an
award whose backlog is known and drives `Pending:` to zero.

Only the user starts this command, by typing it. If you were not started by a typed `/autofeature:award-close`, stop and tell the user the line to type.

## Prohibitions

- **Do not promote. Push, open the pull request, and ask about the merge.** Commit and push as the work
  goes green, and end with one question: merge it, or leave it to be read (`orchestrator/decisions.md`
  section 1). Promotion is a separate gate. `award-map` Step 9.5 is the gated path to the one live
  database, and it is gated because there is no staging tier and the first
  remote load is directly into what real customers price against.
  Leaving finished, green, committed work sitting on an unpushed branch is not
  caution about that gate. It is unfinished work wearing caution's clothes, and
  it reads to whoever asked as another outstanding item.
- **Do not close a residual by re-labelling it.** Turning a `Pending:` into a
  `By design:` because it is hard is the failure this whole method exists to
  make visible. `By design:` is for a boundary where closing it would mean
  pretending to verify a judgement — never for a boundary you would rather not
  cross today.
- **Do not touch another award's rules** to make this one work. If a shared rule
  is wrong, that is a finding about both awards and a separate decision.
- **Do not skip Step 2** because the backlog "looks clear enough". It is the step
  that decides whether the number you are burning down is real.

## Missing information is a design task (always active)

"We don't hold that data" is the beginning of the work, not the end of it. Half
of what this command closes will be a clause waiting on a fact, and the answer is
never to leave it waiting. Name the channel — the `employee-facts` list a Staff
form fills in, or the `RequiredInput` prompts a finding raises — and where
neither fits, specify the record concretely enough to build.

`${CLAUDE_PLUGIN_ROOT}/awards/data-requirements.md` has both channels and their
shapes. It introduces no new mechanism, because the service has both already and
the product renders both.

## Plugin files

Read `${CLAUDE_PLUGIN_ROOT}/awards/gap-axes.md` and
`${CLAUDE_PLUGIN_ROOT}/awards/service-conventions.md` before Step 3.

This command's step files are in `${CLAUDE_SKILL_DIR}/steps/`.

## Where things stand

Collected as this command loaded, for the folder it was started in. If the target repo is a
different folder, or something has changed since, run `af-context award <folder>` again and trust
that instead.

```!
af-context award 2>/dev/null || echo "(af-context did not run. Collect these facts in the first step.)"
```

## Settings

Set per user with `/plugin configure autofeature`. A value that still shows as a `${user_config...}`
placeholder has not been set: use the fallback beside it. Refer to these by name in the steps and
never paste a placeholder into a shell command.

| Setting | Value | Fallback when unset |
|---------|-------|---------------------|
| Default mode | `${user_config.default_mode}` | the owner file's `mode:`, else `checkpoint` |

## Args

- `<AWARD_CODE>` — required. Refuse without one.
- `clauses: 20,10,17` — close only these, in this order. Use it to take the
  under-payers first and stop, which is a legitimate finish rather than a partial
  one.
- `mode:checkpoint` (default) unless the Default mode setting says otherwise / `mode:automated`. Two hard checkpoints stop in
  both: the repaired backlog (Step 2) and the final closure (Step 4).

## Why this is not `award-map resume`

`resume` picks up a mapping mid-flight, on its own branch, with its state file
intact, and it assumes Steps 0 to 5 are behind it. Four things differ here and
each changes what the command must do:

- **The award has already shipped, or may have.** Every edit is against something
  an employer might be pricing against today. No-regression is a gate, not a
  closing formality.
- **The unit of work is one clause, not the award.** Closing six clauses and
  stopping is a result. A mapping run has no such stopping point.
- **The order is risk, not clause number.** During a first mapping everything
  gets built anyway so the order is arbitrary. Here it is the whole decision:
  three of one award's 114 residuals said they under-pay, and those three are
  worth more than the other 111 together.
- **The backlog may not be countable yet.** A `Pending:` that names no limb and
  no capture channel is not a task. Repairing that comes before building, and it
  changes the size of what follows in both directions.

## Steps

Read a step's file when that step starts, not before, and follow it to its end before opening the
next. After the conversation has been summarised, re-read the file for the step you are on before
doing anything else.

**`--steps`.** If the arguments are exactly `--steps`, print the table below and stop. Read nothing
else and run nothing.

| Step | What it does | File |
|------|--------------|------|
| 0 | Preflight: resolve the service, local database only, baseline green, snapshot every award | `steps/00-preflight.md` |
| 1 | The state, and the only ordering that matters | `steps/01-state.md` |
| 2 | Repair the ledger until the backlog is countable. **Hard checkpoint.** | `steps/02-repair-ledger.md` |
| 3 | Close, one clause at a time (other awards may not move) | `steps/03-close.md` |
| 4 | Confirm, and run award-verify. **Hard checkpoint.** | `steps/04-confirm.md` |

## Resume

`git checkout award/<code-lowercase>-close`, re-run `npm run closure -- <CODE>`,
and continue from the first clause still `Pending:`. The closure run is
idempotent and is the source of truth about where the work actually is, which is
the point of having it. The state file is a convenience; the ledger is the state.
