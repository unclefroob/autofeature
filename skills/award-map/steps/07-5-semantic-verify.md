## Step 7.5: Semantic verification

The eight closure axes prove a clause was read and a rule is reachable. None of
them prove a rule's `days_of_week`, `time_from`, `priority` or `kind` says what
the clause it cites actually says — that's a different question, answered
probabilistically rather than with a boolean, which is why it is its own step
and not a ninth axis.

Run `/autofeature:award-verify <CODE>` (`${CLAUDE_PLUGIN_ROOT}/awards/verify-workflow.md`
has the mechanism: two agents independently re-derive each predicate-bearing row
from its clause text alone, blind to what shipped and to each other, and a third
argues the shipped row is wrong only where they disagree).

Any `confidence: high` finding is a hard stop here, in checkpoint mode and in
automated mode alike: fix the row and re-run scoped to that clause, or record
the override and the reasoning for it in the state file — an override is a
judgement call and belongs beside the others from Step 4, not made silently.
`medium`/`low` findings and the cleared disagreements carry forward into the
review pack rather than blocking on their own.
