## Step 1: The state, and the only ordering that matters

```bash
af-award-build <CODE> && af-award-db local -- npm run closure -- <CODE>
af-award-compare <CODE>
```

Record both. The second lists what the other mapped awards have and this one does
not, which is backlog no `Pending:` names (`award-map` Step 5b). Then triage every residual by **how it fails**, which is the ship
criterion from `award-map` Step 8 turned into a work order:

```sql
SELECT clause, left(note, 160) FROM rule_coverage
 WHERE instrument_id = '<CODE>' AND note LIKE 'Pending:%'
 ORDER BY clause;
```

Read each and sort it into one of three:

- **A — silently under-reports.** The rule does not fire, so a figure comes back
  complete-looking and low. Nobody notices, and it is somebody's wages.
- **B — errs toward over-reporting.** A breach flagged that the award permits,
  overtime counted generously. Arguable, never takes money off an employee.
- **C — refuses visibly.** Returns `unevaluated`, or the engine raises. The
  caller knows they did not get an answer.

**A first, always, and A is usually tiny.** On the award this command was written
for, exactly 3 of 114 were A and they shared one cause. B and C are ordinary
backlog and the clause order between them barely matters.

Most notes will not say which they are, because direction-of-error was not a
rule when they were written. Deciding is reading the clause and asking what the
engine does today when the rule is absent. Where you cannot tell, say so and
treat it as A — the conservative direction is to assume a gap under-pays.
