---
name: award-map
description: |
  Map an Australian modern award into rosterio-compliance-service so it can be priced and roster-checked, with every rule citing a clause and mechanically checkable against the award's own words.
  Use it to map one award enumeration-first against a FIXED work list, through ship and promotion to the one deployed database behind explicit user sign-off.
argument-hint: "<AWARD_CODE> [mode:checkpoint|automated] [resume]"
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
  - WebFetch
  - WebSearch
  - Agent
  - Workflow
  - Skill
  - TaskCreate
  - TaskUpdate
  - TaskList
  - Monitor
  - TaskStop
  - PushNotification
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature — Award Mapping

Maps one modern award into `rosterio-compliance-service`. This is **not** the
feature pipeline. It borrows autofeature's branch/review/ship machinery at the
end and nothing else, because the work here is reading an award, not designing
software.

Only the user starts this command, by typing it. If you were not started by a typed `/autofeature:award-map`, stop and tell the user the line to type.

## Iron Laws

1. **Never write a rate.** A rule names a `penalty_description` verbatim and the
   engine fetches the Commission's figure. A number the Commission did not
   publish is a defect even when it is right.
2. **Never approximate a closed vocabulary.** `rule_roster.kind`,
   `rule_allowance.trigger`, `rule_allowance.unit`, `rule_leave.accrual_method`
   and `rule_roster.overtime_consequence` are `CHECK`-constrained. An award
   needing a value that does not exist is **refused and written into the ledger**,
   never bent into the nearest existing one.
3. **Never mark a clause `modelled` from recollection.** `source` must be
   `award_text`, meaning somebody opened it.
4. **Classify every finding on the spot** as unread, inexpressible, or open
   reading (`gap-axes.md`). Only the first opens work.
5. **Done is the eight checks in Step 8, not an opinion and not closure alone.**
   Closure says the award was read and every rate can be reached. It does not say
   a rule is right, that a clause has a test, that a screen exists, or that the
   other awards have nothing this one lacks. No step reports completion on any
   other basis.

## Prohibitions

- No rate, penalty percentage or dollar figure written by hand anywhere.
- No `rule_roster.kind`, `trigger`, `unit` or `accrual_method` outside the
  existing `CHECK` lists without a deliberate, approved schema and engine change.
- No `status = 'modelled'` with `source <> 'award_text'`.
- No `partial` without its sub-clauses itemised.
- No residual without a `Pending:` or `By design:` disposition.
- No editing MA000004's rules to make a shared check pass. If a shared check
  needs to change, it changes for a reason that is written down.
- No reporting completion on any basis other than Step 8's eight checks.
- No picking one reading of a clause that can honestly be read two ways. It is a
  customer choice: both readings shown, starting from the one that does not pay
  an employee less.
- No rule in the engine without the screen that feeds it and shows it (Step 7.7).
- No shipping past a `confidence: high` semantic-verification defect without
  either fixing the row or writing the override and its reasoning into the
  state file.
- No presenting a green closure + verification run to the user as a compliance
  guarantee. It is evidence a mapping is mechanically sound. Say what it is.
- No considering a mapping "done" because the PR merged. It is done when
  Step 9.5 has run against the actual deployed database and the user has
  confirmed it — there is no staging tier today, so this is the only
  rehearsal an award gets before it prices a real shift.

## Missing information is a design task (always active)

"We don't hold that data" is the beginning of the work, not the end of it. When a
clause cannot be modelled, a rule cannot be checked or a finding cannot be
answered because a fact is not captured, **design the capture**: which existing
channel carries it, under what key and type, who answers it and when.

This service already has two channels and the product renders both — the
`employee-facts` list a Staff form fills in, and the `RequiredInput` prompts a
finding raises. Check those first. Only where neither fits do you specify a new
record, and then specify it concretely enough to build: the model, the field, the
screen.

The one legitimate stop is a fact that cannot exist for anybody — a judgement, an
intention, something outside any system's reach. *Was this agreement genuine* is
that. *We never added the field* is not, and filing the second under the first is
how a finite backlog stops being finite.

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.

This command's step files are in `${CLAUDE_SKILL_DIR}/steps/`.

**Read all five of these in full before Step 1. Where one disagrees with the
service's own code, schema or docs, the service is right: say so, and note the
line to correct.**

- `${CLAUDE_PLUGIN_ROOT}/awards/service-conventions.md` — the service being extended
- `${CLAUDE_PLUGIN_ROOT}/awards/gap-axes.md` — the eight axes, and why ACCOUNTED and
  IMPLEMENTED are two verdicts rather than one
- `${CLAUDE_PLUGIN_ROOT}/awards/data-requirements.md` — which existing channel each
  `Pending:` is waiting on, and which ones need a product change first
- `${CLAUDE_PLUGIN_ROOT}/awards/rule-tables.md` — what the vocabulary can and cannot say
- `${CLAUDE_PLUGIN_ROOT}/awards/verify-workflow.md` — semantic verification, run at Step 7.5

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

- `<AWARD_CODE>` — required, e.g. `MA000003`. Refuse to proceed without one.
- `mode:checkpoint` (default) unless the Default mode setting says otherwise — stop at every checkpoint below.
  `mode:automated` — run through, but the four **hard** checkpoints still stop:
  the transcription (Step 2), the expressiveness triage (Step 4), the human
  sign-off on the closure + semantic-verification report (Step 8), and
  promotion to the live database (Step 9.5). They are where judgement is
  exercised, where the mapping's claim to be trustworthy is earned, or where
  the action stops being reversible, and none of the four may be skipped.
- `mode:unattended` — for somebody who wants one decision, at the end. Only when the user asks for it in
  these words or their own ("no questions, I only want to decide whether to ship"). The checks at Steps 2,
  4, 7.5 and 8 all still run in full, and nothing is waved through, but the run does not wait at them.
  Where a step file says stop and present, do this instead:
  1. Do the step's own checks and fix what they find.
  2. Decide what is left by the standing rules: the award's own words over any summary, a reading that
     could go either way becomes a customer choice with the safer default, a shared-code defect is
     fixed when the fix keeps every mapped award's results the same, and every `needs_capability` item
     is built.
  3. Write each decision under `## Decided without asking` at the top of the review pack: what was open,
     what was chosen, the clause, and what would change it.

  It still stops for a failed safety check (the wrong award version, a transcription that does not
  reconcile, an incomplete triage, a changed result for another award). It always stops at the end of
  Step 9 with the one question it leaves: merge these, or leave them to be read. Loading the rules into the
  live database (Step 9.5) is a separate question with its own yes, asked after the merge and after the
  rehearsal. A yes to the merge is never a yes to that.
- `resume` — pick up from the state file, see Resume.

## Pipeline

```
0 preflight ─ 1 acquire ─ 2 transcribe [HARD CHECKPOINT] ─ 3 shape ─
4 triage [HARD CHECKPOINT] ─ 5 stand up closure → WORK LIST ─
6 author (burn down) ─ 7 scenarios ─ 7.5 semantic verification ─
7.6 clause audit ─ 7.7 app, manager and live screens ─
8 closure run + review pack [HARD CHECKPOINT] ─ 9 ship ─
9.5 promote [HARD CHECKPOINT]
```

Every load of the award's files into a local database is `af-award-build <CODE>`
(Step 1 sets it up). `npm run rules:load` on its own is a dated change to a
database that already has the award, and refuses anything else.

The order matters and was arrived at the hard way. The closure axes cannot run
before Step 2, because two of them take the transcription as input. They must run
before Step 6, because their first output **is** the work list, and a mapping
that burns down a list fixed in advance cannot drift the way one that reads and
then audits does.

## State file

Everything is recorded in `.autofeature/awards/<CODE>-map.md` in the service repo
as it happens: decisions, refusals, transcription provenance, closure runs. On
`resume`, read it and continue from the last completed step.

## Steps

Read a step's file when that step starts, not before, and follow it to its end before opening the
next. After the conversation has been summarised, re-read the file for the step you are on before
doing anything else.

**After a summary, re-read three things, in this order:** this file; the state file
(`.autofeature/awards/<CODE>-map.md`), to find the last step marked done; and the step file of the
step after it, from the table below. The plugin writes a checkpoint before each summary and names
the step file last read, but it can only name a file it saw being read: on Hospitality every
checkpoint said `(none)`, and the summary carried the work on from memory. So the state file is what
says where the run is. Mark each step done in it, with the date, as it finishes, and write a
`## Now` line at its top saying what is in hand (which sub-step, which agents are out, which run
folder holds the inputs), so a summary loses nothing the file does not hold.

**`--steps`.** If the arguments are exactly `--steps`, print the table below and stop. Read nothing
else and run nothing.

| Step | What it does | File |
|------|--------------|------|
| 0 | Preflight: find the service, record the baseline by name, branch | `steps/00-preflight.md` |
| 1 | Acquire the award's own words, and set the base every build starts from | `steps/01-acquire.md` |
| 2 | Transcribe the enumeration. **Hard checkpoint.** | `steps/02-transcribe.md` |
| 3 | Read the shape of the extract | `steps/03-shape.md` |
| 4 | Expressiveness triage. **Hard checkpoint.** | `steps/04-triage.md` |
| 5 | The work list: closure, and what the other awards have | `steps/05-closure.md` |
| 6 | Author, burning the list down | `steps/06-author.md` |
| 7 | The scenario suite, and whole situations judged blind | `steps/07-scenarios.md` |
| 7.5 | Semantic verification (high-confidence findings stop the run) | `steps/07-5-semantic-verify.md` |
| 7.6 | The clause audit: from every clause to what implements it | `steps/07-6-clause-audit.md` |
| 7.7 | Reach the person using it: every input has a screen, shared screens name this award's clauses, seen live | `steps/07-7-app.md` |
| 8 | Closure run and review pack. **Hard checkpoint.** | `steps/08-closure-review.md` |
| 9 | Ship: push the branches and open the PRs (no merge), then what re-opens a shipped award | `steps/09-ship.md` |
| 9.5 | Promote to the one deployed database. **Hard checkpoint. Production.** | `steps/09-5-promote.md` |

---

## Resume

`git checkout award/<code-lowercase>` first — resume picks up work, not a fresh
branch. Then read `.autofeature/awards/<CODE>-map.md`, find the last completed
step, run `af-award-build <CODE>` and `af-award-db local -- npm run closure --
<CODE>` to re-establish the balance, and continue. The closure run is idempotent and is the source of truth about where
the mapping actually is, which is the point of having it.
