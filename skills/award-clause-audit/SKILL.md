---
name: award-clause-audit
description: |
  Coverage verification for an award already mapped into rosterio-compliance-service, run INWARD: starts at the award as the Commission published it and asks, of every clause, what points at this.
  Standalone and re-runnable. Run it after `award-close` finishes an award, after a variation adds clauses, or whenever "are there gaps?" needs an answer that is a list rather than an opinion.
argument-hint: "<AWARD_CODE> [sections: 15,16,17] [group-size: 25]"
model: opus
allowed-tools:
  - Bash
  - Read
  - Write
  - AskUserQuestion
  - Workflow
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature — Award Clause Audit

Asks what is **missing**, not whether what is there is right.

`/autofeature:award-verify` starts from a rule row and asks whether it matches its clause. This starts
from a clause and asks whether anything implements it. Both questions are worth asking and neither
answers the other: a row can be perfectly derived from a clause that the award never had, and a clause
can impose a real obligation that no row, no test and no ledger entry has ever mentioned. `award-verify`
cannot see the second case, and not because it is written carelessly — its own SQL only ever SELECTs
rows that exist, so a clause with no row is not a finding, it is not an input. A clean run of one is not
a clean run of both.

Read `${CLAUDE_PLUGIN_ROOT}/awards/clause-audit-workflow.md` in full before Step 5. It has the reasoning
for the two judgement rules that make the verdicts trustworthy; the script itself is
`${CLAUDE_PLUGIN_ROOT}/workflow-scripts/award-clause-audit.js`, started by path in Step 5. Do not re-derive the
mechanism or retype the script.

## The direction that had no command

Four verification layers reported clean while sixteen clauses of MA000004 had no implementation at all.
Not one of them was broken. Every one of them ran outward, from something we wrote toward the award:

- `verify.ts` — our rule rows reference real published rates.
- `/autofeature:award-verify` — our rule rows say what their clauses say.
- the test suite — the engine behaves the way our rows say.
- the coverage ledger — every clause has a **row**, and the row's `status` was written by a generator
  whose boilerplate note read *"Cited by this service's own rule data, so the engine acts on it"* — a
  claim about rule data made without reading rule data. For five clauses it was false.

A clause with nothing pointing at it is invisible to all four, and running them more often produces
nothing, because they share an enumeration: the rows we happen to have. The audit that found the sixteen
gaps worked by enumerating the **award** instead and asking, clause by clause, what points at this. That
is this command.

The award's own enumeration is `fwc_clause` — Layer A, mirrored from the Commission and never edited.
Not the coverage ledger, which is a transcription and is smaller: on MA000004 the award has 332 clauses
and the ledger has 221 rows, so 111 clauses are outside the ledger's own completeness check, which is a
check over the ledger's rows.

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

## Where things stand

Collected as this command loaded, for the folder it was started in. If the target repo is a
different folder, or something has changed since, run `af-context award <folder>` again and trust
that instead.

```!
af-context award 2>/dev/null || echo "(af-context did not run. Collect these facts in the first step.)"
```

## Args

- `<AWARD_CODE>` — required, e.g. `MA000004`.
- `sections:` — optional comma list of top-level clause numbers or schedule letters (`15,16,B`),
  restricting the audit to those sections. Use it to re-audit what a variation touched rather than
  re-running the whole award. A scoped run must say in its report that the rest of the award was **not**
  looked at this time, or it reads as an audit of the award.
- `group-size:` — optional, the target number of clauses per auditor. Default 40. Lower it if a section
  group's file is large enough that an auditor starts skimming; the cost is linear in the number of
  groups and the failure it prevents is a `tested` verdict nobody checked.

## Steps

Read a step's file when that step starts, not before, and follow it to its end before opening the
next. After the conversation has been summarised, re-read the file for the step you are on before
doing anything else.

**`--steps`.** If the arguments are exactly `--steps`, print the table below and stop. Read nothing
else and run nothing.

| Step | What it does | File |
|------|--------------|------|
| 1 | Resolve the service and connect (database identity check, production runs) | (this file) |
| 2 to 4 | Enumerate, index and partition, in one script | `steps/02-enumerate.md` |
| 5 | Run the Workflow | `steps/05-workflow-and-report.md` |
| 6 | Report | `steps/05-workflow-and-report.md` |
| 7 | Record the run, which is not optional | `steps/07-record.md` |

## Step 1: Resolve the service and connect


The service folder, its branch and state are already under "Where things stand" above. Run `af-award-db path` below only if that block is missing or out of date. Always run `af-award-db which`, because that block is a snapshot, not proof of the database.

Every database step goes through `af-award-db`, a script the plugin puts on the path. It finds the
service, loads `.env`, prints which database it is about to use (host only, never the password), and
refuses with a `STOP:` line if that is not the database the step asked for. Each Bash call is a fresh
shell, so nothing set up in one call survives to the next; the script makes every call say where it is
pointed.

```bash
af-award-db path      # the service path
af-award-db which     # the database the audit will read
```

**Production runs.** When this is asked for against the deployed database, run `af-award-db proxy up`
first and pass `--prod` to `af-award-clauses` below. Its output must show `PRODUCTION step: database
host is 127.0.0.1:55433`; a run whose output shows another host, or none, did not audit production and
is reported as not done. Stop the proxy with `af-award-db proxy down` afterwards.

There is deliberately no system `psql` here. Inside `af-award-db`, `psql_query "<sql>"` comes from the
service's `scripts/lib/psql.sh`, which routes through a container.

## What this is not

It is an enumeration and a reading, not a proof. Auditors can misread a clause the way a person can, and
the verdict most likely to be wrong is the one that ends the enquiry: `covered_not_applicable`. The
workflow makes an auditor say what in the clause text makes it unactionable, and makes the synthesizer
flag any such verdict on a clause about money or rostering, precisely because the ledger's own word for
it was wrong five times.

It also does not check that anything is **correct**. A `tested` verdict means a test exists and asserts
something, not that the assertion is right; a `modelled` clause with a transposed day is `tested` here
and a defect in `/autofeature:award-verify`. The two run in opposite directions over the same award and
neither subsumes the other — this one asks *what is missing*, that one asks *is this row right* — so a
clean run of one is not a clean run of both, and `/autofeature:award-scenarios` still asks the third
question neither can, which is whether a real week's pay comes out right.
