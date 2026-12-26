---
name: award-drift
description: |
  On-demand check for whether a mapped award's wording has moved since it was last mapped or verified. Re-fetches the award text, diffs it clause-by-clause against what's stored, names exactly which rule rows are affected, and re-authors WITH HISTORY PRESERVED — a shift dated before the variation must still price against the reading that was actually in force then.
argument-hint: "<AWARD_CODE>"
model: sonnet
disable-model-invocation: true
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Skill
  - Workflow
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature — Award Drift Check

Only the user starts this command, by typing it. If you were not started by a typed `/autofeature:award-drift`, stop and tell the user the line to type.

Answers one question: **has this award's own wording changed since we last checked it?** This is about
the award's *text* moving, a new penalty condition, a widened span, a changed roster concession, not
about dollar figures.

**Two things this checks, and they need different mechanisms because they come from different sources.**
The award's *text* is fetched live from the Fair Work library, so it can be diffed (Steps 1-2). The
Commission's *pay database* — the workbooks in `data/raw/` — has no fetch script at all; they're placed
by hand. A variation that changes wording is caught here. A variation that adds a wholly new priced
condition is only caught if someone separately re-downloads the workbooks, which this command cannot do
and will not silently assume happened — see Step 2b.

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


## Where things stand

Collected as this command loaded, for the folder it was started in. If the target repo is a
different folder, or something has changed since, run `af-context award <folder>` again and trust
that instead.

```!
af-context award 2>/dev/null || echo "(af-context did not run. Collect these facts in the first step.)"
```

**`--steps`.** If the arguments are exactly `--steps`, print this command's step headings, one per
line, and stop. Read nothing else and run nothing.

## Step 1: Resolve and snapshot what's currently stored


The service folder, its branch and state are already under "Where things stand" above. Run the `af-award-db path` command below only if that block is missing or out of date.

```bash
cd "$(af-award-db path)" && pwd    # the service path
mkdir -p .autofeature/awards/<CODE>
git check-ignore -q .autofeature/awards/<CODE>/x || echo '.autofeature/awards/*/' >> "$(git rev-parse --git-path info/exclude)"
cp "data/raw/award-text-<CODE>.json" .autofeature/awards/<CODE>/award-text-before.json
```

The copy goes under the service's `.autofeature/` rather than `/tmp`, which a restart wipes halfway
through a drift check.

Every SQL step below runs through `af-award-db`, a script the plugin puts on the path: `af-award-db
local -- psql_query "<sql>"`. Each Bash call is a fresh shell, so nothing set up in one call survives to
the next; the script loads `.env`, prints which database it is using and refuses anything that is not
local. There is deliberately no system `psql`; the query runs through the service's `scripts/lib/psql.sh`.
This command works on the local database only; a check of the deployed one is promotion, under
`award-map` Step 9.5.

If that file doesn't exist, this award was never fetched — nothing to diff against, stop and say so.

## Step 2: Re-fetch and diff

```bash
mkdir -p .autofeature/logs; git check-ignore -q .autofeature/logs || printf '.autofeature/logs/\n.autofeature/run-state/\n' >> "$(git rev-parse --git-path info/exclude)"
timeout --signal=TERM --kill-after=15 10m npm run award:fetch -- <CODE> < /dev/null > .autofeature/logs/award-fetch.log 2>&1; echo "exit=$?"
```

(The first line creates the log folder and keeps it out of git. A fetch that hits the limit is reported, not retried in a loop; see
`orchestrator/run-limits.md`.) This overwrites `data/raw/award-text-<CODE>.json` with today's version. Compare:

```bash
python3 - <<'PY'
import json
before = json.load(open(".autofeature/awards/<CODE>/award-text-before.json"))
after  = json.load(open("data/raw/award-text-<CODE>.json"))

if before["operativeFrom"] != after["operativeFrom"]:
    print(f"OPERATIVE DATE MOVED: {before['operativeFrom']} -> {after['operativeFrom']}")

b = {c["clause"]: c["text"] for c in before["clauses"]}
a = {c["clause"]: c["text"] for c in after["clauses"]}

added   = sorted(set(a) - set(b))
removed = sorted(set(b) - set(a))
changed = sorted(k for k in (set(a) & set(b)) if a[k] != b[k])

print(f"added: {added}")
print(f"removed: {removed}")
print(f"changed: {changed}")
PY
```

If all three lists are empty and the operative date matches: **nothing moved.** Still run Step 2b before
stopping — a clean text diff says nothing about whether the pay database is current.

## Step 2b: Flag possible pay-database staleness

There is no fetch script for the workbooks, so this can only surface the question, never answer it:

```bash
af-award-db local -- psql_query "SELECT award_code, version_number FROM fwc_award WHERE award_code = '<CODE>'"
```

Report the loaded version alongside a reminder to check
[the FWC Modern Awards Pay Database](https://www.fwc.gov.au/agreements-awards/awards/modern-awards-pay-database)
for a newer release, particularly if today's date is on or shortly after 1 July (the Annual Wage Review
takes effect then) or if Step 2 found a text change at all — a variation substantial enough to move the
award's wording is exactly the kind that tends to add a new priced row, not just reword an old one.

## Step 3: If anything moved, scope it

For every clause in `changed`/`added`/`removed`, find what cites it. Every branch matches the rule
tables `awards/verify-rows.sql` covers, plus `rule_evidence`, which semantic verification does not check,
so a clause touching it is not silently missed:

```bash
af-award-db local -- psql_query "
SELECT 'rule_condition' AS tbl, clauses FROM rule_condition WHERE instrument_id = '<CODE>' AND clauses LIKE '<clause>%' AND operative_to IS NULL
UNION ALL SELECT 'rule_span', clauses FROM rule_span WHERE instrument_id = '<CODE>' AND clauses LIKE '<clause>%' AND operative_to IS NULL
UNION ALL SELECT 'rule_overtime_threshold', clauses FROM rule_overtime_threshold WHERE instrument_id = '<CODE>' AND clauses LIKE '<clause>%' AND operative_to IS NULL
UNION ALL SELECT 'rule_junior_band', clauses FROM rule_junior_band WHERE instrument_id = '<CODE>' AND clauses LIKE '<clause>%' AND operative_to IS NULL
UNION ALL SELECT 'rule_allowance', clauses FROM rule_allowance WHERE instrument_id = '<CODE>' AND clauses LIKE '<clause>%' AND operative_to IS NULL
UNION ALL SELECT 'rule_roster', clauses FROM rule_roster WHERE instrument_id = '<CODE>' AND clauses LIKE '<clause>%' AND operative_to IS NULL
UNION ALL SELECT 'rule_leave', clauses FROM rule_leave WHERE instrument_id = '<CODE>' AND clauses LIKE '<clause>%' AND operative_to IS NULL
UNION ALL SELECT 'rule_break_placement', clauses FROM rule_break_placement WHERE instrument_id = '<CODE>' AND clauses LIKE '<clause>%' AND operative_to IS NULL
UNION ALL SELECT 'rule_break_entitlement', clauses FROM rule_break_entitlement WHERE instrument_id = '<CODE>' AND clauses LIKE '<clause>%' AND operative_to IS NULL
UNION ALL SELECT 'rule_evidence', clauses FROM rule_evidence WHERE instrument_id = '<CODE>' AND clauses LIKE '<clause>%' AND operative_to IS NULL
"
```

`operative_to IS NULL` means "currently in force." Only the live row needs scoping here — a historical
row that's already closed out from a previous variation isn't affected by this one.

## Step 4: Report — keep it short

```
<CODE> drift check — <today's date>

Operative date: unchanged | moved <old> -> <new>
Clauses changed: <list, or "none">
Clauses added:   <list, or "none">
Clauses removed: <list, or "none">

Pay database: version N loaded — check the FWC database for a newer release (see Step 2b)

Affects N existing rule rows across these tables: <list>, OR "affects nothing currently modelled".

Next step: re-author with history preserved (Step 5), then /autofeature:award-verify <CODE> clauses: <the changed clause list>
```

If a clause was **added** and nothing cites it yet, that's new obligation this service doesn't model at
all — flag it for `/autofeature:award-map`-style triage (expressible / needs-capability / refuse), not
for Step 5, which only re-authors rows that already exist.

## Step 5: Re-author with history preserved

**Never delete a superseded row** — see "Re-authoring after a variation" in `service-conventions.md` for
why. In short: the engine already resolves rules against `operative_from`/`operative_to`, so a shift
dated before this variation is supposed to still price against the old reading.

The fix lives in the **source SQL files**, not in a live UPDATE against the database, because
`rules-load.sh` reconstructs the full award from files on every `db:reset` — the files have to contain
the full history for a fresh database to have it. For each affected row, in the award's `.sql` file:

1. **Close the old row.** Find its `INSERT` and add a sibling `UPDATE` (or, if the file only ever inserts,
   change the existing row's `operative_to` from its default) so `operative_to` = the new award's
   `operativeFrom` date (the one Step 2 just fetched). Do not delete or edit the old row's predicate —
   it's the historical record of what was in force before.
2. **Insert the new row.** Same clause, corrected predicate, `operative_from` = the new `operativeFrom`
   date, transcribed `clause_text` from the freshly fetched text.
3. **A clause the variation added entirely** gets only step 2 — there's no prior row to close.
4. **A clause the variation removed** gets only step 1 — close it, insert nothing. Update its
   `rule_coverage` note to say so and when.

Then `af-award-build <CODE> --set-base` and `af-award-build <CODE>`, which build a local database from
the files as a fresh one would be, holding both the old and new rows, and run `/autofeature:award-verify <CODE> clauses: <the affected list>`, scoped to
the **new** rows only (Step 2 of that command already filters `operative_to IS NULL`, so the closed
historical rows are left alone rather than re-litigated).

A note for whoever builds `scripts/closure.ts`: the current-vs-ever-read distinction in
`service-conventions.md` applies to the axes too. Get it backwards and a re-authored award reports either
false ambiguity or a false coverage gap.

After resolving drift, consider `/autofeature:award-audit <CODE>` — a variation
changes clauses, and a clause whose reading changed may carry a disposition that
no longer fits it.
