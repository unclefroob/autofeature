---
name: award-clause-audit
description: |
  Coverage verification for an award already mapped into rosterio-compliance-service, run INWARD: starts at the award as the Commission published it and asks, of every clause, what points at this.
  The direction nothing else has. `verify.ts` checks our rows reference real rates; `award-verify` checks our rows say what their clauses say; the test suite checks the engine behaves the way our rows say; the coverage ledger checks every clause has a row — and the row's status was self-asserted. All four run outward, from what we wrote toward the award, so a clause with NOTHING pointing at it is not a finding in any of them, it is not an input. Sixteen clauses of MA000004 had no implementation at all while all four reported clean.
  Enumerates every clause of the award, hands each auditor the verbatim clause text plus the ledger row, the rule rows and the test citations for its sections, and requires exactly one verdict per clause — tested / modelled_untested / covered_not_applicable / gap / mismodelled — then merges the verdicts into a deduped, prioritized work list.
  Standalone and re-runnable. Run it after `award-close` finishes an award, after a variation adds clauses, or whenever "are there gaps?" needs an answer that is a list rather than an opinion.
  Invoke as:
    /autofeature:award-clause-audit <AWARD_CODE>
    /autofeature:award-clause-audit <AWARD_CODE> sections: 15,16,17
    /autofeature:award-clause-audit <AWARD_CODE> group-size: 25
model: opus
allowed-tools:
  - Bash
  - Read
  - Write
  - AskUserQuestion
  - Workflow
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the request says `model: fable`. If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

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


## Args

- `<AWARD_CODE>` — required, e.g. `MA000004`.
- `sections:` — optional comma list of top-level clause numbers or schedule letters (`15,16,B`),
  restricting the audit to those sections. Use it to re-audit what a variation touched rather than
  re-running the whole award. A scoped run must say in its report that the rest of the award was **not**
  looked at this time, or it reads as an audit of the award.
- `group-size:` — optional, the target number of clauses per auditor. Default 40. Lower it if a section
  group's file is large enough that an auditor starts skimming; the cost is linear in the number of
  groups and the failure it prevents is a `tested` verdict nobody checked.

## Step 1: Resolve the service and connect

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

## Step 2 to 4: Enumerate, index and partition, in one script

```bash
af-award-clauses <CODE> [--sections 15,16,B] [--group-size 40] [--prod]
```

The citation index searches `test/` and `src/` once per clause, so give the Bash call `timeout: 600000`.
The script writes everything to `.autofeature/awards/<CODE>/clause-audit/` in the service and prints a
short summary. It stops (exit 3) when the award has no clause text loaded: zero clauses means
`npm run award:fetch` and `npm run award:load` have not run for this award. There is no audit to do,
not "no gaps" but *no enumeration*, which is the same distinction the whole command is about. Say so
and stop.

What it does, and the rules each part holds:

- **The award's own enumeration is `fwc_clause`**, Layer A, mirrored from the Commission and never
  edited. Not the coverage ledger, which is a transcription and is smaller.
- **Two ledger numbers, printed before anything is spent.** `clauses with no ledger row` is the ledger's
  blind spot stated as a number: clauses of the published award its completeness check cannot report on,
  because that check counts its own rows. On MA000004 it is 111 of 332. `ledger rows with no clause` is
  the same error pointed the other way: a disposition about a clause the award does not have, which
  usually means a renumbering landed and nobody noticed. Report both in Step 6 whatever the auditors
  find.
- **The rule tables are discovered, not listed.** `award-verify` works from a fixed list of nine, and a
  stale list is how `rule_break_entitlement` came to be read by nothing and reported as skipped by
  nothing. A command whose purpose is finding what nothing points at cannot afford its own version of
  that hole, so the script asks the database which `rule_*` tables carry a `clauses` column. A rule table
  created tomorrow is in this audit tomorrow.
- **A citation is stripped to its clause** (`15.7(b)` counts for `15.7`, the granularity `fwc_clause`
  numbers at); without it every paragraph-level citation matches nothing. **`clause_text` is dropped
  from every rule row**, because the auditor already holds the award's own words.
- **The test-citation index is a hint, and the workflow tells every auditor so.** It matches `cl 15.7`
  and `clause 15.7`, with a trailing check so `cl 15.1` does not match `cl 15.10`. The first line it
  returns for MA000004's cl 10 is a sentence in a block comment saying cl 10 is a heading; a run that
  counted hits would report the award far better covered than it is. `suites.tsv` holds every
  `describe`/`it`, so an auditor can resolve a citation to an assertion or show there is none.
- **Groups are whole top-level sections**, packed up to `group-size:` clauses, because judging a
  sub-clause without its siblings is how a container heading gets read as an obligation. A section
  larger than the group size is not split: a schedule's classification definitions are judged against
  each other or not at all.
- **`sections:`** filters the clause list before partitioning, and the summary says the rest of the
  award was not audited.

The summary ends with the checks this command relies on, each PASS or FAIL: `clauses.json` has one
record per clause of the award; the group clause ids, concatenated, equal the clause list exactly; every
group file was written; and every requested section exists. A partition that drops a clause produces an
audit that never knew the clause existed, which is precisely the state the sixteen gaps were in. Any
FAIL stops the run (exit 3). Do not start the workflow on it.

## Step 5: Run the Workflow

Read `.autofeature/awards/<CODE>/clause-audit/workflow-args.json` and pass its content as `args`. It is a
JSON object (`{ award, service, suites, groups }`), not a string, and the script cannot read the file
itself.

```
Workflow({ scriptPath: "${CLAUDE_PLUGIN_ROOT}/workflow-scripts/award-clause-audit.js", args: { award: "<CODE>", service: "<service path>", suites: "<suites path>", groups: <the groups array from workflow-args.json> } })
```

Unlike `award-verify`, the clause text is **not** passed inline. A whole award's verbatim text is
hundreds of kilobytes and the auditors need to read files anyway to check citations, so they are handed
paths and read them.

Cost is **one auditor per group plus one synthesizer**, nine agents for a 332-clause award at the
default group size (the summary prints the number). That is small next to `award-verify`. It is not
small in wall time: each auditor reads dozens of clauses in full and opens test files to confirm what
the citation index only suggests, and that reading is the work. Say the group count and the agent count
before firing it. A `sections:`-scoped re-audit is one or two agents and can be run without asking.

The workflow runs in the background and returns a finished `report` string. When it finishes, save that
report (Step 6) and print it; do not rebuild it.

## Step 6: Report

The workflow's `report` already holds this order, built in code so this turn only has to save and print
it, whatever model the session is on when the workflow finishes. Add item 5 from the Step 2 summary.

1. **Unverdicted clauses first, before any count.** `cutByLimit`, `unverdicted` and `lostGroups` from the workflow. A
   run that verdicted 290 of 332 clauses did not audit the award — it audited 290 clauses and does not
   know about 42, and each of those is in the same state the sixteen gaps were in: nothing pointing at
   it and nothing saying so. Re-run those sections scoped before quoting a total. Leading with the
   number that looks like success is how the previous four layers were read.
2. **Gaps** (`severity: high` in `defects`) — the clause, the obligation its text imposes, and what the
   service does instead of implementing it. Ordered by what **underpays**: a missing penalty reaches a
   payslip and nobody notices; a missing check refuses a lawful roster loudly and gets fixed the same
   day. These are the output.
3. **Mismodelled** — what is modelled contradicts the clause, both sides quoted. Cross-check any of
   these against `/autofeature:award-verify` scoped to that clause before acting: this command did not
   re-derive the predicate and is not the better instrument for deciding a row is wrong.
4. **Modelled but untested**, and the `test_plan` — the deduped work list. Say plainly that it is a set
   of proposals: an agent wrote each entry from a clause and a file listing, so the file it names may
   not be the right home and the assertion may need the award read again before it can be written.
5. **The two ledger reconciliation numbers from Step 2** — clauses with no ledger row, ledger rows with
   no clause. Report them even on a clean audit; they are facts about the ledger, not opinions of an
   agent, and they are the cheapest evidence in the run.
6. **Coverage of this run** — clauses audited, of how many in the award, and the counts whole:
   `143 tested / 136 not-applicable / 37 modelled-untested / 16 gaps / 0 mismodelled`. Quote all five.
   "16 gaps" alone is read either as a catastrophe or as a rounding error depending on the reader's
   mood; the other four numbers are what make it a measurement. If this was a `sections:`-scoped run,
   say plainly that the rest of the award was **not** looked at.

Append the findings to `.autofeature/awards/<CODE>-review.md` under a `## Clause audit — <date>` heading
rather than overwriting what is already there.

## Step 7: Record the run — which there is currently nowhere to do

`award-verify` ends by calling `npm run verified -- <CODE>`, and that step exists because a verification
whose result lived only in a markdown file was invisible to `npm run closure`, which printed
`IMPLEMENTED` identically for a verified award and a never-verified one. The same argument applies here
with the same force, and **this command must not reuse that record**:

- `verification_run` records rows checked, defects found and defects real over `PREDICATE_TABLES`. This
  command checks no predicate and reads no `PREDICATE_TABLES` row for correctness. Writing 332 clauses
  into `--rows` would make `closure` print `correctness VERIFIED — 332 rows` for an award whose
  predicates nobody re-derived. That is the same lie the record was built to stop, wearing the record's
  own uniform.
- The staleness key is wrong in both directions. The predicate fingerprint hashes rule rows, so a
  variation that **adds a clause** to `fwc_clause` — the thing that most obviously invalidates a clause
  audit — does not move it at all, and an unrelated edit to a rule row moves it when the audit is still
  perfectly good.

So: do **not** call `npm run verified` from this command. Report the run, write it to the review file,
and say in the report, in one sentence, that this audit is recorded nowhere the tooling can see. That
sentence is the finding, and it should be uncomfortable to write, because it is the identical shape of
failure `verified.ts` was written to end.

What closing it properly would take, concretely, so this is a specification rather than a complaint:

- a `clause_audit_run` table alongside `verification_run` — `instrument_id`, `audited_at`,
  `award_fingerprint`, `git_commit`, `sections_audited`, `clauses_in_award`, `clauses_verdicted`,
  `gaps`, `mismodelled`, `report_path`, `note`;
- `award_fingerprint` hashed over `(fwc_clause.clause, fwc_clause.text)` for the award **plus**
  `(rule_coverage.clause, rule_coverage.status)` — the enumeration and the dispositions, which are what
  this command reads. Deliberately not `rule_coverage.note`, for the reason `predicateFingerprint`
  excludes `clause_text`: lengthening a note is what an audit asks for, and hashing it would mark an
  award stale for having acted on the report;
- `clauses_verdicted < clauses_in_award` recorded rather than rounded, so a partial run can never read
  as a whole one;
- a `scripts/clause-audit.ts` and an `"audited"` npm script with `verified.ts`'s read/write split — no
  arguments reads the state and must never write, arguments write it — and a third `closure` verdict
  line beside `coverage` and `correctness`.

Until that exists, say so. Do not invent a command to call.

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
