---
name: award-audit
description: |
  Read-only audit of an award ALREADY mapped, against the principles the method holds today. Writes nothing, changes nothing, ships nothing.
  Exists because awards are mapped over months and the method keeps learning.
argument-hint: "<AWARD_CODE | all>"
model: opus
allowed-tools:
  - Bash
  - Read
  - Grep
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature — Award Audit

Checks a mapped award against the principles as they stand **now**, not as they
stood when it was mapped. It never edits. Its output is a list of findings and a
recommendation, and acting on any of them is a separate, deliberate decision.

## Missing information is a design task (always active)

"We don't hold that data" is the beginning of the work, not the end of it. This
command's most valuable finding is a residual that stopped at the absence of a
fact instead of designing its capture — so hold the principle while reading, and
do not repeat the error in the report by writing "needs more data" about a
finding.

## Why this exists

An award is mapped once and the method improves for years afterwards. Three
changes in one week made every previously-shipped award unaudited:

- **ACCOUNTED is not IMPLEMENTED** (v1.16.0). "Closed" was printed on eight zero
  axes and read as "done". It meant the award had been *read*.
- **Every `Pending:` names what carries it** (v1.16.1).
- **Missing information is a design task** (v1.17.0). A `Pending:` owes a design,
  not an observation.

None of those existed when MA000004 shipped. It is not defective for that — it
is simply unmeasured against them, and the only way to know is to look.

## What this is not

It is not a correctness check. Every finding here is about whether the mapping
*says what it means* — whether a backlog item is schedulable, whether a
transcription can be checked, whether a disposition is the right one. A rule can
pass every check in this file and still be wired to the wrong day of the week.

`award-verify` answers that, and the two are complements: this one reads what was
written about the award, that one re-derives the award from its own text.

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
| 1 | The two verdicts | `steps/01-verdicts.md` |
| 2 | The mechanical checks (every query goes through `af-award-db local`) | `steps/02-mechanical-checks.md` |
| 3 | The candidate finders: SQL narrows, a person reads | `steps/03-candidate-finders.md` |
| 4 | Report. Edits nothing, opens no branch. | (this file) |

## Step 4: Report

In this order:

1. **The two verdicts**, and the `Pending:` count if not implemented.
2. **`Pending:` without a capture design** — the count, then the clauses. This is
   the backlog that cannot be scheduled, and it is the point of the audit.
3. **Mechanical findings**, each with its count including zero.
4. **Candidates read**, with your reading of each and a recommendation. Where you
   did not reach a view, say that rather than guessing.
5. **What was not checked.** Name it. This audit reads the ledger and the
   transcriptions; it does not re-derive a single predicate from the award's
   words — that is `award-verify`, and a clean audit is not a clean verification.

Do not edit anything. Do not open a branch. The output is a decision for a person:
which findings are worth a pass, and when.

**Acting on the findings is `/autofeature:award-close <CODE>`.** It takes the
backlog this audit measured and builds it, in the order this audit's direction-of-
error reading implies. Keeping the two apart is deliberate: a command that both
judges the work and does it will always find the work acceptable.
