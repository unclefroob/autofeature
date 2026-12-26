---
name: award-verify
description: |
  Semantic verification for an award already mapped into rosterio-compliance-service: checks that every predicate-bearing rule row (day, time, priority, threshold, kind) actually matches what its cited clause says, not just that it exists and is reachable.
  Standalone and re-runnable — use it after ingestion or on its own after a wage review or an award variation touches specific clauses.
argument-hint: "<AWARD_CODE> [tables: rule_condition,rule_span] [clauses: 15,15A,21]"
model: opus
allowed-tools:
  - Bash
  - Read
  - Write
  - AskUserQuestion
  - Workflow
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature — Award Semantic Verification

Checks correctness, not coverage. `/autofeature:award-map`'s eight closure axes prove every clause was
read and every rule is reachable; none of them prove a rule's `days_of_week`, `time_from`, `priority` or
`kind` actually says what the clause it cites says. This command answers that question the way payroll
systems answer "was this figure entered correctly": independently, twice, before trusting it.

Read `${CLAUDE_PLUGIN_ROOT}/awards/verify-workflow.md` in full before Step 2. It has the reasoning for the
design; the script itself is `${CLAUDE_PLUGIN_ROOT}/workflow-scripts/award-verify.js`, started by path in Step 3.
Do not re-derive the mechanism or retype the script.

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

- `<AWARD_CODE>` — required, e.g. `MA000003`.
- `tables:` — optional comma list, restricts to those `rule_*` tables. Default: all nine the workflow
  covers (`rule_condition`, `rule_span`, `rule_overtime_threshold`, `rule_junior_band`, `rule_allowance`,
  `rule_roster`, `rule_leave`, `rule_break_placement`, `rule_break_entitlement`).

  **This list and `PREDICATE_TABLES` in `scripts/lib/verification.ts` have to hold the same tables.**
  They did not: `rule_break_entitlement` was in the service's count of predicate rows and in neither
  the query nor the workflow's `SCHEMAS`, so nine rows across two awards were never read and no
  run said so. A table missing from the query is not reported as skipped — the workflow only skips
  what it was handed and could not type — so the coverage line reads clean while the table is
  invisible. Before adding a predicate-bearing table to the service, add it to
  `${CLAUDE_PLUGIN_ROOT}/awards/verify-rows.sql` and to `SCHEMAS` in
  `${CLAUDE_PLUGIN_ROOT}/workflow-scripts/award-verify.js` as well.
- `clauses:` — optional comma list of clause prefixes (e.g. `15,15A`), restricts to rows whose `clauses`
  column starts with one of them. Use this for a targeted re-check after an award variation, rather than
  re-running the whole award.

## Steps

Read a step's file when that step starts, not before, and follow it to its end before opening the
next. After the conversation has been summarised, re-read the file for the step you are on before
doing anything else.

**`--steps`.** If the arguments are exactly `--steps`, print the table below and stop. Read nothing
else and run nothing.

| Step | What it does | File |
|------|--------------|------|
| 1 | Resolve the service and connect (database identity check, production runs) | (this file) |
| 2 | Pull every predicate-bearing row, and gate on the count | `steps/02-pull-rows.md` |
| 3 | Run the Workflow | `steps/03-workflow-and-report.md` |
| 4 | Report | `steps/03-workflow-and-report.md` |
| 5 | Record the run, which is not optional | `steps/05-record.md` |

## Step 1: Resolve the service and connect


The service folder, its branch and state are already under "Where things stand" above. Run `af-award-db path` below only if that block is missing or out of date. Always run the count check, because that block is a snapshot, not proof of the database.

Every database step goes through `af-award-db`, a script the plugin puts on the path. It finds the
service, loads `.env`, prints which database it is about to use (host only, never the password), and
refuses with a `STOP:` line if that is not the database the step asked for. Each Bash call is a fresh
shell, so nothing set up in one call survives to the next; the script is what makes every call say
where it is pointed instead of trusting what an earlier call set.

```bash
af-award-db path      # the service path; note it
af-award-db local -- psql_query "SELECT count(*) FROM rule_clause_group WHERE instrument_id = '<CODE>'"
```

A zero count means this is the wrong command; map the award first with `/autofeature:award-map`.

**Production runs.** When `award-map` Step 9.5 (or the user) asks for this against the deployed
database, every call uses `af-award-db prod` (and `af-award-verify-rows <CODE> --prod`) in place of
`local`, after `af-award-db proxy up`. Its output must show `PRODUCTION step: database host is
127.0.0.1:55433`. A run whose output shows another host, or no host line, did not check production and
is reported as not done. A production DATABASE_URL left over in a local call is refused rather than
used, which is the mix-up that once reported production as verified from local data.

There is deliberately no system `psql` here. Inside `af-award-db`, `psql_query "<sql>"` and
`apply_sql <file>` come from the service's `scripts/lib/psql.sh`, which routes through a container.

## What this is not

It is a second, independent reading, not a proof. Two agents can share a blind spot on an unusual
construction the way two people can. A `high`-confidence defect is strong enough to block; a clean run is
evidence worth having, not a guarantee — the review pack still needs the human sign-off `award-map.md`
calls for before anything ships.

`/autofeature:award-audit` is the complement: this command re-derives predicates
from the award's words, that one reads what was written *about* the award — the
dispositions, the transcriptions, the backlog. A clean run of either is not a
clean run of both.
