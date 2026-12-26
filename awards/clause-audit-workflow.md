---
status: CUSTOM
description: The Workflow script for the clause audit — one verdict per clause of the award, derived from the clause's own words rather than from what the service says about it, then merged into a deduped work list.
---

# Clause audit — the Workflow script

## What this closes, and what it doesn't

Every other check this service has runs **outward**: from something we wrote, toward the award.
`verify.ts` checks our rule rows reference real published rates. `award-verify` checks our rule rows say
what their clauses say — but its own SQL only ever SELECTs rows that exist, so a clause with no row is
not a finding, it is not an input. The test suite checks the engine behaves the way our rows say. The
coverage ledger checks every clause has a **row**, and the row's `status` was self-asserted: written by a
generator whose boilerplate note read *"Cited by this service's own rule data, so the engine acts on
it"* — a claim ABOUT rule data, made without reading rule data. For five clauses it was simply false.

A clause with nothing pointing at it is invisible to all four. Sixteen clauses of MA000004 had no
implementation at all while four verification layers reported clean.

This runs **inward**. It starts at `fwc_clause` — the award as the Commission published it, the layer
this service mirrors and never edits — and asks, for every clause in it, *what points at this?* Nothing
else in the family asks that question, and no amount of running the others more often produces it,
because they are all downstream of the same enumeration: the rows we happen to have.

It does not replace them. It cannot tell you a row is wrong — it never re-derives a predicate — and a
`tested` verdict here means a test exists and asserts something, not that the assertion is right. The
two directions are complements and a clean run of either is not a clean run of both.

## A `not_applicable` verdict must cite the clause, never the ledger

`covered_not_applicable` is the verdict that hides gaps, because it is the one that ends the enquiry. It
is also the verdict the ledger hands out for free: 136 of MA000004's clauses carry `not_applicable`, and
the auditor is shown that status as context.

So the discipline is: **the ledger's own word is not evidence for agreeing with the ledger.** That is
circular in exactly the way the boilerplate note above was circular, and it is the specific mechanism
that produced five false `modelled` rows. An auditor may only return `covered_not_applicable` if it read
the clause text and can say, in its own words, what makes the clause unactionable — *this is the
definitions clause*, *this is the dispute-resolution procedure*, *this is a heading with no prose of its
own*. "The ledger says not_applicable" is not that sentence, and a verdict whose evidence is the ledger
is worth exactly as much as the generator that wrote it.

The inverse holds and is cheaper to check: a clause the ledger calls `not_applicable` whose heading
names money or rostering — rates, penalties, overtime, breaks, leave, rosters — is where a wrong
disposition would hurt most. The synthesis pass flags those rather than accepting them.

## A test citation is a hint, not a test

Each auditor is handed an index of which test files mention its clauses, built by grepping for `cl 15.7`
and its variants. That index is a **starting point for reading, not evidence**. The very first line it
returns for MA000004's cl 10 is a sentence inside a block comment in `award-text.test.ts` explaining
that cl 10 is a heading. Counting that as coverage would report a clause tested on the strength of prose
about it.

So an auditor claiming `tested` must open the file and name the `describe`/`it` that asserts the
behaviour — engine output, API response, or a property of the loaded data. A row existing is not an
assertion. This is the same rule `verify-workflow.md` holds for behavioural claims, pointed at coverage
instead of at mechanism: **an agent that did not open the file cannot say what the file does.**

## Every clause gets a verdict, and the script checks that it did

The reference implementation asked each auditor for "exactly N entries, no silent skips" in the prompt
and then trusted the answer. Asking politely and not checking is the failure this whole command exists
to correct, so the script does the arithmetic itself: it is handed the clause ids each group covers, and
it diffs them against the ids that came back. What is missing is returned as `unverdicted`, named clause
by clause.

The same applies to a whole auditor dying. `parallel()` resolves a failed thunk to `null`, and filtering
the nulls away — which the reference did — silently drops forty clauses and leaves a run that looks like
it covered the award. An unverdicted clause is not a `covered_not_applicable`; it is the exact state
this command was built to make visible, and it must survive into the output.

## What each auditor is handed

The clause text for a whole award is far too large to pass through `args` — MA000004's is hundreds of
kilobytes — so unlike `award-verify`, which passes its rows inline, this passes **file paths**. The
command writes one JSON file per group and the auditor reads it. Each file holds, for that group's
sections only:

```
{ award, sections: ["15","16","17"],
  clauses: [ { clause, heading, text,          // verbatim, from fwc_clause
               coverage: { status, note, source } | null,   // the ledger row, or null if there is none
               rules: [ { tbl, citedAs, row } ],            // every rule_* row citing this clause
               tests:  [ "test/golden/retail-shifts.test.ts:88: ..." ] } ] }
```

`coverage: null` — a clause of the published award with no ledger row at all — is not an edge case worth
a footnote. On MA000004 it is 111 of 332 clauses, because the ledger was written against a transcribed
clause list and the award has more clauses than the transcription did. Those clauses are invisible to
the ledger's own completeness check, which is a check over its own rows.

## Running it

The script is `workflow-scripts/award-clause-audit.js` in the plugin. `skills/award-clause-audit/SKILL.md`
starts it by path; that call has to live in the command file, because the plugin folder's path is only
filled in there. **Workflow scripts have no database access and no shell**, so the enumeration, the
citation index and the partition are built first by `af-award-clauses <CODE>`, which writes everything
under `.autofeature/awards/<CODE>/clause-audit/` in the service, including `workflow-args.json`. Then
`af-award-run-file award-clause-audit <that file> --copy <that folder>` copies the folder into a new
run folder, points the group paths at the copies, and writes `run.js`, the script with the args inside
it, which the command starts by path. The next `af-award-clauses` overwrites the group files; the run
folder keeps the ones the audit actually read.

**Inputs** (`args`):

- `award`, `service` (the absolute service path), `suites` (the path of `suites.tsv`).
- `groups`: `[ { sections: ["15","16"], clauses: ["15","15.1",...], file: ".../g3.json" } ]`. The
  clause ids are small and are what the script checks the verdicts against; the text is in the file.
- `appDoes`: what the calling app does itself, one duty a line, from `.autofeature/awards/app-does.txt`
  in the service. Every auditor is told, and judges a duty met there by the coverage note that says
  so; with no such note, it is a gap (the note is missing). Without the list, an auditor reports "the
  app does this" as a gap, and the reverse mistake is worse: a note claiming the engine does what the
  app does read as covered on Hospitality until the audit opened the code.
- `maxGroups` (optional, default 80): a safety limit, not a sample. Groups past it are not audited, and
  their clauses are logged and returned as `cutByLimit`.

**What it returns:** `report`, the finished markdown report with `cutByLimit`, `lostGroups`,
`unverdicted`, `unexpected` and `duplicates` listed first, then the gaps, mismodelled clauses, the
test plan and the five counts. Beside it the structured fields: `counts`, `verdicts`, `synthesis`
(`defects`, `test_plan`, `summary`) and the lists above.

Cost is **one auditor per group plus one synthesizer**: for a 332-clause award partitioned at roughly
forty clauses a group, nine agents. That is cheap next to `award-verify`, and it is not cheap in wall
time: each auditor reads dozens of clauses and opens test files to check citations, which is the work
and must not be tuned away. A cheaper model that takes the citation index at its word returns a longer
`tested` list and a worse audit.

## Reading the result

`unverdicted` and `lostGroups` come first, before any count. A run that verdicted 290 of 332 clauses did
not audit the award; it audited 290 clauses and does not know about 42, and every one of those is in the
same state the sixteen gaps were in — nothing pointing at it, nothing saying so. Re-run those sections
before reporting a total.

`defects` at `high` severity are the output: a clause of the award with an obligation and no
implementation. They are not defects in the sense `award-verify` means — nothing here has been shown to
be *wrong* — they are absences, and an absence is what the four existing layers structurally cannot see.

`test_plan` is a work list, not a verdict. Its entries are proposals an agent wrote from a clause and a
file listing; the file it names may not be the right home and the assertion it describes may need the
award read again before it can be written. Treat it as the shape of the work rather than as instructions.

`counts` is the number worth quoting, and it must be quoted whole. "16 gaps" on its own is a smaller
statement than it looks; `143 tested / 136 not-applicable / 37 modelled-untested / 16 gaps / 0
mismodelled` says both what is missing and how much of the award was already fine, and the second half
is what stops the first from being read as a catastrophe or as a rounding error.
