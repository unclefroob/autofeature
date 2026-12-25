## Step 7.5: Semantic verification

The eight closure axes prove a clause was read and a rule is reachable. None of
them prove a rule's `days_of_week`, `time_from`, `priority` or `kind` says what
the clause it cites actually says — that's a different question, answered
probabilistically rather than with a boolean, which is why it is its own step
and not a ninth axis.

Run `/autofeature:award-verify <CODE>` (`${CLAUDE_PLUGIN_ROOT}/awards/verify-workflow.md`
has the mechanism: two agents independently re-derive each predicate-bearing row
from its clause text alone, blind to what shipped and to each other, and a third
argues the shipped row is wrong only where they disagree). It ends by recording the
run, which is what `closure` reads.

Any `confidence: high` finding is a hard stop here, in checkpoint mode and in
automated mode alike: fix the row and re-run scoped to that clause, or record
the override and the reasoning for it in the state file — an override is a
judgement call and belongs beside the others from Step 4, not made silently.
In `mode:unattended` do exactly that without waiting: fix the row or record the
override with its clause, re-run scoped, and list it in the review pack.

**Before changing a row on a finding, look for a customer choice on the same
clause** (`src/rules/readings/`). A row that holds the starting answer to an open
question reads as a defect to anybody shown only the clause. One was "fixed" that
way on a high-confidence finding and had to be put back.
`medium`/`low` findings and the cleared disagreements carry forward into the
review pack rather than blocking on their own: the faults left open are listed there by clause, with
who each underpays, and the run is recorded with its found and real counts after the skeptic
(`award-verify` Step 5).

A whole award is run batched (above 40 clause texts: 8 readers and one skeptic, not one agent per
row); the step file says how, and how a fixed row is checked again over the saved answers.
