# award-scenarios — the Workflow

The behavioural companion to `award-verify`. `award-verify` checks each rule row against the clause it
cites; this checks whether a real, whole employment situation comes out of the engine paid correctly —
which is a different question, because two rows each right against their clause can still combine into a
wrong total, and a penalty that should fire and silently does not returns a plausible lower number that
no per-row check questions.

The scenarios are priced deterministically by `npm run scenarios` before this runs. This workflow does
only the judgement, and it does it the way the rest of this family does: independently, twice, blind,
then adversarially where the readers and the engine disagree.

## What a scenario record carries

One object per scenario, from `npm run scenarios`:

```
{ id, title, situation, probes, expect,
  input:   { kind: "price" | "check-roster", ... the exact facts priced },
  clauses: [ { clause, heading, text } ],   // the award's own words
  engine:  { outcome: "priced" | "checked" | "refused", ... what the engine actually did } }
```

## Three disciplines this workflow exists to hold

**The blind readers never see the engine's answer.** Stage 1 is handed the situation, the input, and the
clause text — and nothing from `engine`. A reader shown the number it is meant to check will confirm it;
that is not a reading, it is a rubber stamp. The whole value of the pass is that the expected answer is
computed from the award before it meets the engine's.

**A reader reasons only from the clause text it was given.** A model's training-time memory of what a
retail award pays is exactly the thing under test, and it is often a year and a wage-review out of date.
So a reader that needs a rate the provided clauses do not state must say so — `missingClauseText` — and
must not fill the gap from memory. A confident answer built on a hallucinated penalty rate is worse than
an honest "I was not given enough to say".

**A reader states what SHOULD apply, including what the engine might have left out.** The dangerous
failure is not a wrong number, which stands out — it is a penalty that never fired, which returns a
smaller, plausible number and looks like a cheaper shift. So a reader lists the penalties or findings it
expects on its own account, and Stage 2 checks the engine against that list rather than only checking
the segments the engine chose to return.

**The adjudicator is told the customer's choices.** A scenario priced on the starting answer of an open
question looks wrong to anybody shown only the clause. On MA000009 the adjudicator, not told, called
two recorded choices engine defects. It is given the choices on the clauses each scenario cites and
rules `customer_choice` where the difference is exactly one of them; if the clause's words rule the
starting answer out, that is still `engine_defect`. The readers are never told: they stay blind.

**A record shows every line of its total.** Segments, minimum payments, the meal break payment,
waiting time, all-purpose allowances and higher duties. A record whose segments do not make its total
and that lacks those fields is listed first (`incompleteRecords`), because readers and adjudicator
then argue about a sum neither can see.

## Running it

The script is `workflow-scripts/award-scenarios.js` in the plugin. `bin/af-award-run-file` writes a
copy of it with the args inside (`run.js`), in a new folder under `.autofeature/awards/<CODE>/runs/`
for each run, and the command starts that copy by path. A workflow script cannot read files, and args
of this size retyped into a call were cut short or mistyped.

**Inputs** (`args`):

- `award`: the award code.
- `scenarios`: the records above, or the `only:` subset.
- `choices`: the award's customer choices, `{ clause, question, suggested, options }` (`--choices`).
- `service`: the service folder, so a claim about what the engine does can quote a file and line.
- `mode` (`auto`, `each` or `batched`), `batches` (default 3), `batchAbove` (default 10),
  `skepticMax` (default 25 scenarios per adjudicator).
- `maxScenarios` (optional, default 300): a safety limit, not a sample. Scenarios past it are not run,
  and are logged and returned as `cutByLimit`.

**What it returns:** `report`, the finished markdown report with `incompleteRecords`, `cutByLimit` and
`lost` (scenarios that got no ruling at all) listed first, then defects ordered by which way the money
moves, customer choices, ambiguous, seed-wrong, confirmed and the coverage line. Beside it the
structured fields: `mode`, `defects`, `customerChoice`, `ambiguous`, `seedWrong`, `confirmed`, `lost`,
`cutByLimit`, `incompleteRecords`.

## Two modes, the same findings

`each`: two readers and an adjudicator per scenario, `3N` agents. `batched`: the scenarios split across
`batches` files, two blind readers per file (each reads its whole file, situation by situation), then
one adjudicator, on opus, rules on every scenario with all of it in front of it. MA000009's 22
scenarios were 66 agents one way and 7 the other, and found the same defects. `auto` batches above 10.
The cost of batching is that a reader carries several situations at once; the prompt tells it to treat
each on its own, and the adjudicator still sees both readings of every one. Say the agent count before
starting either.

## Reading the result

`defects` block: the engine contradicts the award on a real situation. Each names the segment or finding,
what the award requires instead, and the direction the money moves — `underpays` is the one that reaches
a payslip. Fix the rule or the engine, then re-run the scenario.

`ambiguous`: the award genuinely leaves it open, or the clause text handed to the readers was not enough
to decide. Either is a real finding — the first is a note for the review pack, the second means the
scenario should carry more clauses next time.

`seedWrong`: the test is mis-specified. Fix the scenario in `test/scenarios/<AWARD>.ts`, not the engine.

`confirmed`: both blind readers derived the engine's answer independently and neither expected a penalty
it omitted. This is evidence the situation is handled, not a proof the award is — it is the handful of
situations somebody thought to write, and the coverage line in the report must say so.
