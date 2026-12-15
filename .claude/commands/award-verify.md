---
name: award-verify
description: |
  Semantic verification for an award already mapped into rosterio-compliance-service: checks that every predicate-bearing rule row (day, time, priority, threshold, kind) actually matches what its cited clause says, not just that it exists and is reachable.
  Closes the one gap the eight closure axes cannot: they prove a clause was read and a rule is reachable, never that it was read correctly. This does, by having two agents independently re-derive each row from the clause text alone, diffing against what shipped, and running a third adversarial pass only where they disagree.
  Standalone and re-runnable — use it after ingestion (award-map's Step 7.5 calls it) or on its own after a wage review or an award variation touches specific clauses.
  Invoke as:
    /autofeature:award-verify <AWARD_CODE>
    /autofeature:award-verify <AWARD_CODE> tables: rule_condition,rule_span
    /autofeature:award-verify <AWARD_CODE> clauses: 15,15A,21
model: opus
allowed-tools:
  - Bash
  - Read
  - Write
  - AskUserQuestion
  - Workflow
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the request says `model: fable`. If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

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

## Step 1: Resolve the service and connect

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

## Step 2: Pull every predicate-bearing row, and gate on the count

Workflow scripts have no database access, so the rows are fetched here and handed to the workflow as
`args`. The query is `${CLAUDE_PLUGIN_ROOT}/awards/verify-rows.sql`: one branch per table, its
`jsonb_build_object` shaped to match `db/schema.sql` field for field, because the diff in the workflow
is only meaningful if the field names line up exactly.

```bash
af-award-verify-rows <CODE> [--tables rule_condition,rule_span] [--clauses 15,15A]
```

It writes `.autofeature/awards/<CODE>/verify-args.json` (the Workflow's `args`) and
`verify-excluded.json` in the service, and prints `COUNTED`, `PULLED`, every excluded row with its
reason, the number of distinct clause texts (which is what the run costs), and the gate.

The rows are the **current** reading only (`operative_to IS NULL`). An award re-mapped after a variation
keeps its closed historical rows beside the current ones (see "Re-authoring after a variation" in
`award-drift.md`). Verifying a historical version is a deliberate, separate request: copy the SQL file
and swap `operative_to IS NULL` for `operative_from <= '<AS-OF DATE>' AND (operative_to IS NULL OR
operative_to > '<AS-OF DATE>')`.

### The gate. Any part failing stops the run before the Workflow is invoked (exit 3).

`COUNTED` is the service's own count of this award's predicate rows, the one `predicateFingerprint`
hashes and `closure` quotes, so it filters neither `clause_text` nor `operative_to`. `PULLED` is what
this command can read. Once, fifteen rows sat inside a fingerprint of ninety-two while a run verified
seventy-seven, reported "77 rows", and was recorded as the award's verification. Advice to "find out
why for every missing row" was addressed to whoever was reading, and nobody was, so the script checks:

1. **The tables in `verify-rows.sql` are exactly `PREDICATE_TABLES`** in the service. A table missing
   from the query is not reported as skipped (the workflow can only skip what it was handed), so the
   coverage line reads clean while the table is invisible.
2. **`COUNTED = PULLED + EXCLUDED`.**
3. **No row is `COUNTED BUT UNREADABLE`.** A predicate row with no `clause_text` is one the service
   counts and this command cannot check, because there are no words to check the fields against. It is
   a hole in the verification with a row inside it. The fix is upstream: `npm run award:load` if the
   award text was never loaded, or writing the transcription into the row. Then run Step 2 again.

`superseded` rows are a legitimate exclusion and are still named, which keeps "legitimate" from quietly
absorbing case 3. Both numbers go in the report and in the `--note` in Step 5 (`verified 77 of 92
predicate rows, 15 superseded`), so that "verified 77 rows" can never be read as "verified the award".
`--tables` and `--clauses` scope `COUNTED` the same way as the pull.

One thing the gate cannot see: a predicate-bearing table in **neither** the SQL file nor
`PREDICATE_TABLES`. That is `verification-scope.test.ts`'s job in the service, and it is why
`verify-rows.sql` keeps one `FROM rule_xxx` per line.

A near-empty result usually means `award-text.sql` has not run yet: `clause_text` is null on everything,
and there is nothing to check the words against.

## Step 3: Run the Workflow

Read `.autofeature/awards/<CODE>/verify-args.json` and pass its content as `args`. It is a JSON object
(`{ award, rows }`), not a string, and the script cannot read the file itself.

```
Workflow({ scriptPath: "${CLAUDE_PLUGIN_ROOT}/workflow-scripts/award-verify.js", args: { award: "<CODE>", rows: <the rows array from verify-args.json> } })
```

Cost scales with **distinct `(table, clause_text)` groups, not row count**: two blind readers per group
always, and one skeptic per distinct dispute where a shipped row disagrees. Step 2 printed the group count. For a first run on
a whole award, say so before firing it; this is real spend, not a cheap lint pass. A `clauses:`-scoped
re-check after a variation is small enough to run without asking.

The workflow runs in the background and returns a finished `report` string. When it finishes, save that
report (Step 4) and print it; do not rebuild it.

## Step 4: Report

The workflow's `report` is the report. It was built in code so this turn only has to save and print it,
whatever model the session happens to be on when the workflow finishes. It holds, in this order:

1. **What was not checked**: rows cut by the limit, rows lost inside the workflow, **unresolved** rows
   (a reader disagreed with the shipped row and the skeptic never returned; re-run scoped to these
   clauses, an unresolved disagreement is not a pass) and skipped rows. These come first because a
   total read before them overstates the run.
2. **Confirmed defects** (`confidence: high`): the clause, the shipped value, what the skeptic says it
   should be and why. These block: either fix the row and re-run this command scoped to that clause, or
   write the override and the reason into `.autofeature/awards/<CODE>-map.md`.
3. **Confirmed defects** (`medium`/`low`) and **cleared disagreements**, for the review pack, not a
   blocker.
4. **Coverage of this run.** Put Step 2's `PULLED` of `COUNTED` and its excluded rows beside the
   workflow's coverage line, and if this was a `clauses:`-scoped run, say plainly that the rest of the
   award was **not** re-checked this time.

If invoked standalone (not from `award-map`), append the findings to
`.autofeature/awards/<CODE>-review.md` under a `## Semantic verification — <date>` heading rather than
overwriting anything already there.

## Step 5: Record the run, which is not optional

Run it through `af-award-db local --` (or `af-award-db prod --` for a production run), so the record is
written to the same database that was checked.

```bash
af-award-db local -- npm run verified -- <CODE> \
  --rows <checked> --found <total defects> --real <confirmed after the skeptic pass> \
  --tables <all | the tables: list you were given> \
  [--clauses <the clauses: list you were given>] \
  --report .autofeature/awards/<CODE>-review.md \
  --note "<one sentence a person can act on>"
```

**This is the step that makes the verification visible to everything else.**
Without it the result lives in a markdown file in a working directory, and
`npm run closure` — the command everyone actually reads — has no way to know
whether an award has ever been checked. It printed `IMPLEMENTED` identically for
a verified award and a never-verified one, and `IMPLEMENTED` gets read as "done".

That is the same failure three times over: `closed` meant *read*, `accounted`
meant *the backlog is complete*, `implemented` means *nothing is unbuilt*. Each
was taken for "done" by the next person to look, and each time the fix was to
stop asking a word to carry what a record should. This is the record.

`closure` now prints two verdicts, coverage and correctness, and the second is
read from what this step writes:

```
  coverage      IMPLEMENTED — every clause read, every published rate
                reachable, every rule quoting the award ...

  correctness   VERIFIED 2026-08-16 — every predicate row, 38 rows,
                17 finding(s) of which 2 real.
```

Three rules for writing it honestly:

- **`--found` and `--real` are both required**, because the gap between them is
  the useful number. One run reported 17 and 5 survived a second pass, of which
  2 were real — the other twelve were short transcriptions rather than wrong
  rules, and a record showing only "2" would hide that the run's first output
  was mostly noise about its own inputs.
- **`--tables` and `--clauses` record the SCOPE.** A run over `rule_roster`
  alone is a real result and must never read as a whole-award verification. The
  verdict quotes the scope back, so "verified" always says verified of what.
- **Record it after the defects are fixed, not before.** The record fingerprints
  the predicate rows as they stand when it is written; writing it first and then
  fixing two rows leaves a record that describes rules nobody checked.

### Staleness looks after itself

The record hashes the predicate rows themselves — the days, times, thresholds,
priorities and kinds this command actually read. Change one and the verdict
becomes `STALE` on its own:

```
  correctness   STALE — verified 2026-08-16 over every predicate row (38 rows),
                but the predicate rows have CHANGED since.
```

A commit hash was the obvious alternative and is the wrong one: it moves when
anything in the repo moves, so every award would read stale after every unrelated
change, and an alarm that always fires is one nobody reads.

`clause_text` and `note` are deliberately **outside** the hash. Lengthening a
transcription is exactly what this command asks for — twelve of one run's
seventeen findings vanished when the passages were lengthened — so hashing them
would mark an award stale for having acted on the report.

## What this is not

It is a second, independent reading, not a proof. Two agents can share a blind spot on an unusual
construction the way two people can. A `high`-confidence defect is strong enough to block; a clean run is
evidence worth having, not a guarantee — the review pack still needs the human sign-off `award-map.md`
calls for before anything ships.

`/autofeature:award-audit` is the complement: this command re-derives predicates
from the award's words, that one reads what was written *about* the award — the
dispositions, the transcriptions, the backlog. A clean run of either is not a
clean run of both.
