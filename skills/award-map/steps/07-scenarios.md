## Step 7: The scenario suite

Two suites, and both are needed. 7a is written by whoever wrote the rules, so it
shares their reading. 7b does not.

### 7a. Tests with a clause on every expectation

The closure axes cannot catch a clause read, cited and transcribed correctly but
wired to the wrong rule — Step 7.5 goes after most of that. What Step 7.5 can't
see is a bug that only shows up when several rules interact over one real shift:
a boundary crossed, a priority resolving the way two individually-correct rules
did not anticipate together. That's what a hand-written scenario still earns its
place doing, and it's bounded by the clause count rather than open-ended.

Write `test/golden/<award-slug>-shifts.test.ts` in the shape of
`retail-shifts.test.ts`, with **a clause cited on every expectation**. Cover at
minimum: each named condition in its own right; a shift crossing a penalty
boundary; a shift crossing local midnight; a shift running outside the span; a
public holiday beating the day it falls on; a public holiday in a state where the
same instant is a different date; each employment type; the junior bands at their
edges; and every roster rule reporting `unevaluated` when given too little
context.

Add the second answer key if the Fair Work Ombudsman publishes a pay guide for
this award. `scripts/extract-pay-guide.ts` exists. Two independent keys that have
to agree with each other as well as with the engine is worth considerably more
than one.

Then every clause with a rule needs a test that would fail without it. The clause
audit at Step 7.6 looks for one, clause by clause, and "modelled but no test
asserts it" is a finding there.

### 7b. Whole situations, judged by readers who have not seen the rules

Write `test/scenarios/<CODE>.ts` in the shape of another award's: about 20 real
situations, each aimed at a place where two rules meet, **with no expected
number**. Cover each employment type, a junior, a public holiday on a weekend,
overtime that crosses a rate change, a shift across midnight, a broken shift
where the award has them, a termination and a period of leave. Then run
`/autofeature:award-scenarios <CODE>`.

Before running it, read one priced record in `scenarios.json` and check that its lines add up to its
`total`: segments, minimum payments, the meal break payment, waiting time, all-purpose allowances and
higher duties. A reader shown segments that do not make the total argues with a sum it cannot see;
the workflow lists such records first, but the fix is in `npm run scenarios`. The adjudicator is
given this award's customer choices (`--choices` on the run file); without them it called two
recorded choices defects.

A defect it finds is fixed and that situation run again. "Ambiguous" is a customer
choice nobody wrote down (Step 4) or a clause the situation should have quoted.
