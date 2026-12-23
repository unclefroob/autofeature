## Step 5: The work list

The thing that decides when this is finished, fixed before a line of rules is
written. It has two halves, because each is blind to what the other sees.

### 5a. The award's own clauses

```bash
af-award-build <CODE> && af-award-db local -- npm run closure -- <CODE>
```

It reports nearly everything open, because nothing is modelled yet. **That output
is half the work list.** Save it to the state file as the opening balance. From
here the number can only go down, and a step that does not move it is a step that
did not do anything.

`closure`, `test/coverage.test.ts`, `test/golden/published-rates.test.ts` and
`test/snapshot.test.ts` already walk every award that has an `enumeration.ts`; there
is nothing to parameterise. The answer-key suite needs this award's
`src/awards/<CODE>/test-shifts.ts` (which shift earns each published condition);
copy the shape from another award's.

Run `closure` for every other mapped award too and save those lines. They must
read the same at Step 8.

### 5b. What the other awards have

```bash
af-award-compare <CODE>
```

An award's own checks start from its own clauses and rows. None of them can see
that the same words have a record on another award, that a screen's citation has
no label here, or that a customer choice is offered everywhere but here. On Fast
Food that was most of what was missing after the ledger read `IMPLEMENTED`. The
list has six kinds (`af-award-compare --help`). It is long at this point and
shrinks as Step 6 builds. What is left at Step 8 is settled one line at a time, with
the reason.

`ALMOST` is the one to read slowly: clauses that match another award's but for a
few words, with the words. Time off for overtime must be agreed "in writing" on
two awards and only "agreed" on a third, and a rule copied across told managers
the wrong thing.

### 5c. Tests that assume a fixed set of awards

`CODE` in that list is every source and test file that names all the other mapped
awards on a line of code and not this one. Each either gains this award or is
settled with why not. Source files first: an award code in `src/engine` or
`src/rules/facts-applies.ts` is a fact that belongs in a row
(`src/data/award-terms.ts`), not a branch to extend. Fix a test by asserting the
set, so it does not need editing for the award after.
