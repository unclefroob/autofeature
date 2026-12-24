---
status: CUSTOM
description: The Workflow script for semantic verification — independent re-derivation + adversarial refutation of every predicate-bearing rule row, checked against the award's own words rather than against itself.
---

# Semantic verification — the Workflow script

## What this closes, and what it doesn't

The eight closure axes in `gap-axes.md` prove a clause was read and a rule is reachable. None of them
prove the rule was **read correctly**. A row can cite the right clause, carry the award's own words
verbatim in `clause_text`, and still have `days_of_week = {6}` where the clause says Sunday, because a
transposition in eleven characters of SQL passes every closure check without difficulty. This is not a
ninth axis — it answers a different question (correctness given coverage, not coverage) and it is
answered probabilistically, not with a boolean, so it stays a separate gate rather than getting folded
into "closed."

The mechanism: every predicate-bearing row already carries two independent statements of the same
claim — `clause_text`, the award's verbatim words, and the structured predicate that was derived from
it. Nothing compares them. So two agents, each given only the clause text and never shown the shipped
row or each other's answer, independently re-derive the predicate. Where both agree with each other and
with what shipped, that is real evidence, because it rules out the one thing self-review can't: the same
misreading producing both the answer and its own check. Where they don't agree, a third agent — briefed
to argue the shipped row is wrong, not to referee — decides whether the disagreement is a real defect or
a benign difference in how the same fact got represented.

This raises confidence. It does not retire the risk. Independent agents can share a correlated blind
spot on an unusual legal construction, so a `high` confidence defect still goes to a human, it's just a
much shorter list than "read every row."

**One wrinkle, found only by running this against real MA000004 data, not by reasoning about it.**
Several rows in a real table share one `clause_text` verbatim — 7 rows for cl 15.1's span, one per day;
3 for cl 15.4's overtime thresholds, one per employment type; several allowances and roster rules too.
Asking a blind reader to derive "the fields for THIS row" without saying which one is unanswerable — it
would flag nearly every one of those rows as a disagreement for no real defect at all, purely from a
one-in-several chance of guessing which row it was even being asked about. The fix isn't to tell the
reader which row — that leaks the exact fact being verified. It's to have it enumerate every row the
shared text describes, then match each shipped row to whichever derived entry agrees with it best. A
shipped row nothing resembles is real evidence on its own. The grouping is done in code, in
`workflow-scripts/award-verify.js`.

**The same wrinkle one stage later, found by a real run on MA000003.** A reader took cl 13.5's "11
hours" for a finish time of 11:00, on all seven whole-day span rows. That is one dispute, and the
script sent seven skeptics to write the same paragraph. So rows share a skeptic when the table, the
clause text and every disputed field's three values (shipped, reader A, reader B) are identical. The
skeptic is shown every row it answers for, the verdict is recorded against each of them, and the
report prints it once with the number of rows it covers. Rows that differ in a disputed value still
get a skeptic each.

## Batched mode, for a whole award

Two readers per clause text and a skeptic per dispute is the right shape for a scoped re-check and
the wrong one for a whole award: on MA000009, 73 distinct clause texts meant two readers each and a skeptic per dispute, about 150
agents.
Run batched, the clause texts split across four files, two blind readers read each file (8 readers),
and ONE skeptic rules on every disagreement at once. It found the same faults.

The readers stay as blind as before: a file holds clause texts and the field guide, numbered, and no
shipped row. Their answers come back keyed by number, and the match and the field-by-field diff are
the same code as in `each` mode. The skeptic is independent of the readers, is shown every dispute
with the clause text, the shipped rows, both readers' values and the customer choices on the clause,
and has the service's code open. It sorts each into:

- **real fault**, with a severity (high: it changes pay or a finding on a real shift) and who it
  underpays, or nobody;
- **customer choice**: the disagreement is exactly an open question, and the row holds its starting
  answer;
- **internal field**: the engine's wiring, which the clause cannot settle;
- **reader error**: the readers misread, and the row follows the clause.

A dispute it does not rule on is `unresolved`, as before. `auto` batches above 40 clause texts; past
80 disputes a second skeptic takes the rest. The batched run returns every reader's raw answers, and
`bin/af-award-verify-batch diff` runs the diff again over saved answers, which is how a fixed row is
re-checked without new readers (the clause text, which is all the readers saw, has not changed).
`af-award-verify-batch split` writes the same blind files for readers run some other way.

## Internal fields are reported apart

Some fields are the engine's wiring rather than the award's words: `window_days` on a roster rule
(how many days of roster it needs to see), `priority` on a condition (which of two matching rows
wins), `trigger` on an allowance (which input a payment hangs off). No clause settles them, so readers
disagree on most rows. On MA000009 61 disputes were these, and they hid the one that changed pay.

So the diff separates them (`INTERNAL_FIELDS` in the script): a row that differs only there is listed
under "Internal fields only" with its values, and goes to no skeptic. A row with a legal difference
(hours, days, limits, percentages, times, kinds) goes to the skeptic with only its legal fields in
dispute. What the internal fields decide is checked where it can be: which rate wins by the golden
tests and the scenarios, the trigger by the screens that send it.

## A verdict that claims behaviour must cite the code

The skeptic is briefed to argue the shipped row is wrong, and a skeptic arguing
well will reach for consequences: *this trigger fires once per shift and then
bills every hour of it, so it is a live overpayment*. That sentence was returned
at `confidence: high` against a row that was correct, and the mechanism it
described does not exist — the engine takes the quantity from the caller, and its
own comment says so.

An agent given a clause and a predicate has read neither the engine nor the
sibling award. It can say what the words mean. It cannot say what the code does
unless it opened the code.

**So a verdict asserting behaviour — "this overpays", "this never fires", "this
is unreachable" — must quote the file and line it read.** A behavioural claim with
no citation is an argument about a mechanism the agent imagined, and it is the
most persuasive kind of wrong answer this workflow produces.

This is also why `high` confidence blocks rather than auto-fixes. Three of the
first run's sixteen `high` findings were overturned by reading two files.

## Tables covered

Nine tables where judgement about **when** and **how much** lives, i.e. where a day, a time, a priority
or a threshold can be transposed: `rule_condition`, `rule_span`, `rule_overtime_threshold`,
`rule_junior_band`, `rule_allowance`, `rule_roster`, `rule_leave`, `rule_break_placement` and
`rule_break_entitlement`. The list lives in three places that must agree: the branches of
`awards/verify-rows.sql`, `SCHEMAS` in `workflow-scripts/award-verify.js`, and `PREDICATE_TABLES` in the
service (`test/verification-scope.test.ts` and `af-award-verify-rows` both check the first against the
last). A table missing from one of them is not skipped, it is invisible.

`rule_leave` and `rule_break_placement` are not optional extras. They're in the set because
`schema.sql`'s own comments record real production bugs in exactly these two: cl 29.3's casual carer's
leave was once converted from "48 hours of elapsed absence" into rostered days, producing a different
wrong number for every casual, and the break-placement modelling gap (cl 16.5) is in the README's own
account of what shipped late. A verification pass that skips the two tables that already burned this
service once is not a serious verification pass.

## Running it

The script is `workflow-scripts/award-verify.js` in the plugin. `skills/award-verify/SKILL.md` starts it
by path; that call has to live in the command file, because the plugin folder's path is only filled in
there. **Workflow scripts have no database or file access**, so the rows are fetched first by
`af-award-verify-rows <CODE>`, which runs `awards/verify-rows.sql` and writes
`.autofeature/awards/<CODE>/verify-args.json` in the service. The command reads that file and passes
its content as `args`, a JSON object, not a string.

`af-award-run-file award-verify <verify-args.json>` writes a copy of the script with the args inside
it, in a new folder per run, and the command starts that copy.

**Inputs** (`args`):

- `award`: the award code.
- `rows`: one entry per predicate-bearing row, `{ tbl, clause, clauseText, predicate: {...the table's
  own field names...} }`. `verify-rows.sql` mirrors `db/schema.sql` field for field, so the diff in
  Stage 2 compares like with like.
- `choices`: the award's customer choices, shown to the skeptic only.
- `service`: the service folder, which the skeptic opens.
- `mode` (`auto`, `each` or `batched`), `batches` (default 4), `batchAbove` (default 40), `skepticMax`
  (default 80).
- `maxRows` (optional, default 3000): a safety limit, not a sample. Rows past it are not checked, and
  are logged and returned as `cutByLimit`.

**What it returns:** `report`, the finished markdown report with anything not checked listed first
(`cutByLimit`, `lostRows`, `unresolved`, `skipped`), then high-confidence defects, the rest, cleared
disagreements and the coverage line. Beside it the structured fields: `checked`, `clean`, `cleared`,
`unresolved`, `defects` (each with `confidence`, `diffs`, `explanation`, `correctedFields`),
`skipped`, `lostRows`, `cutByLimit`, `internalOnly`, `found` and `real` (the numbers the record takes),
`mode`, and in batched mode `readerAnswers`.

The per-table vocabulary (`SCHEMAS`, `ROSTER_KINDS`, `BREAK_PLACEMENT_KINDS`, `ALLOWANCE_UNITS`) is
kept in the script and has to match `db/schema.sql` in the service. A reader whose vocabulary cannot
express the shipped value will always disagree with it, so a stale list manufactures false findings.
`af-award-verify-rows` checks the pulled rows against those lists and fails the gate on a value the
script does not hold, so a list that has fallen behind stops the run instead of colouring it.

`rule_condition` rows carry `qualifying_window`. A window row is a definition ("shiftwork means a
shift starting at or after 6.00 pm"): it decides which shifts a set of rates applies to, by the shift's
start, and states no rate. Without the field a reader gives such a row `whole_shift = true` and the
shipped `false` reads as a defect, which is what three of MA000004's four findings were on
22 December 2026.

## Reading the result

`defects` with `confidence: "high"` are a hard stop — fix the row or write down, in the state file, why
the skeptic is wrong (that override is itself worth a second pair of eyes before ship). `medium`/`low`
go in the review pack for the human sign-off gate; they don't block on their own, because a gate that
blocks on every low-confidence flag gets ignored the first time it's wrong. `cleared` is worth keeping
in the pack too — it's the record of what disagreement turned out to be benign, which is useful the next
time the same reasoning shows up on a different clause. `unresolved` is a real disagreement between
independent readers that never got a verdict because the skeptic agent itself failed — re-run just those
rows before treating the pass as clean; an unresolved disagreement is closer in spirit to a defect than
to a clean row, and must never be counted as either.
