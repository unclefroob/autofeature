## Step 7.6: The clause audit

Steps 5 to 7.5 start from something this run wrote. This starts from the award:
for every clause the Commission published, what points at it? It is the only check
that reads the `By design:` and `not_applicable` notes against the clause's words,
and the only one that finds a clause marked `modelled` that nothing implements.

Commit first. Check `.autofeature/awards/app-does.txt` in the service lists what the calling app does
itself (time-off banks, leave balances, pay runs: one duty a line, with the app file that does it),
because every auditor is told, and every coverage note that leans on it says so in its own words
(Step 6). Then run `/autofeature:award-clause-audit <CODE>`. It ends by recording the run (`npm run
audited`), which `closure` prints as its third verdict, `audit`.

What comes back:

- **gap**: nothing implements it. Build it, or give it a disposition a person
  would accept. A gap that says "done by the app" with no note saying so is fixed by writing the note,
  naming what the app does; a gap where the note said the engine does it and the engine does not is a
  wrong note, and the clause is built or re-noted.
- **mismodelled**: fix it, then Step 7.5 again for that clause.
- **modelled, no test**: write the test (below). On Fast Food this was three clauses
  after everything else was green. On Hospitality it was 132 of 394, because the tests that existed
  were written for the sibling awards and never run on this one.
- **not applicable on a clause about money or rostering**: read the clause again
  yourself. This is the verdict most likely to be wrong.

### The loop, when "modelled, no test" is long

What closed Hospitality's 132:

1. **Split them by section into about four groups**, from the audit's verdicts, so each group's
   clauses are neighbours and no clause is in two groups.
2. **One test-writing agent per group** (`autofeature:award-author`, on sonnet), each given its clauses,
   new test files that are its alone (`test/golden/<slug>-<group>.test.ts`; no agent edits a file
   another has), the shared test lock (Step 6), and these orders: do not change anything under `src/`
   or any rule file; write each test from the clause's own words, with the clause cited on the
   expectation; and **when a row looks wrong, report it with the clause, the row and what the test
   showed, rather than bend the test to pass**. On Hospitality they reported two row faults that way. A test
   made to agree with a wrong row is worse than no test, because the next audit reads it as evidence.
3. Fix the reported rows yourself, each with Step 7.5 scoped to its clause.
4. **Audit the whole award again**, not only the four groups. On Hospitality the second audit took 132
   to 21; one more pass on those 21 closed them.
5. **Record the run that found the final state**, with its gaps and mismodelled counts as that run
   found them. A record made before the fixes describes an award that no longer exists, and a record
   that says "3 gaps, closed the same day" is not an audit of the closed state.

It is done when the whole award has a verdict and the recorded run has 0 gaps and 0 mismodelled.
