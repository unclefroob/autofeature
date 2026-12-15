## Step 7: The scenario suite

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
