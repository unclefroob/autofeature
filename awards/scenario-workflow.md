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

## Running it

The script is `workflow-scripts/award-scenarios.js` in the plugin. `.claude/commands/award-scenarios.md`
starts it by path; that call has to live in the command file, because the plugin folder's path is only
filled in there. A workflow script cannot read files, so the command reads the JSON `npm run scenarios`
wrote and passes the `scenarios` array inside `args`, a JSON object, not a string.

**Inputs** (`args`):

- `award`: the award code.
- `scenarios`: the records above, or the `only:` subset.
- `maxScenarios` (optional, default 300): a safety limit, not a sample. Scenarios past it are not run,
  and are logged and returned as `cutByLimit`.

**What it returns:** `report`, the finished markdown report with `cutByLimit` and `lost` (scenarios that
got no ruling at all) listed first, then defects ordered by which way the money moves, ambiguous,
seed-wrong, confirmed and the coverage line. Beside it the structured fields: `defects`, `ambiguous`,
`seedWrong`, `confirmed`, `lost`, `cutByLimit`.

Cost is two readers per scenario always, plus one adjudicator per scenario: three
agents per scenario, `3N` for N scenarios. A ten-scenario award is small enough to run without
asking; say so before a much larger set.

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
