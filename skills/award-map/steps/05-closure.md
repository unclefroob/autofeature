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
shrinks as Step 6 builds.

**It is settled before Step 6 ends, not at Step 8**, because a line settled late is a line settled
in a hurry. Each line is built, or given a reason in `.autofeature/awards/<CODE>-compare-settled.tsv`,
and the list is always the script's: run `af-award-compare` again, never edit `compare.md`. A reason
quotes this award's clause, and a reason is a claim like a note: read the clause it cites before
writing it. On Hospitality two reasons cited the wrong clause and read as settled. The script now
refuses a reason citing a clause the award does not have, and shows beside each settled line the
heading of what it cites; read that column once, top to bottom, before Step 6 is called done. Step 8
only checks that nothing has reopened.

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

**Widen them all now, in one pass, before Step 6 writes a rule.** Tests that say "the three
awards" in a list, a count or a loop fail one at a time as the new award's files land, and each
failure then reads as a fault in the new work. On Hospitality they were found over a day, a handful
per suite run. `CODE` lines from `af-award-compare` are the list; also `git grep -nE
"\b(three|3) awards\b|toHaveLength\(3\)"` in `test/` for the ones that count without naming. Make
each one read the set from the service (`awardsWithEnumerations()` or the like) and commit that on
its own: it should pass before the new award has a single rule.

Expect per-test time limits to be too short for an award with several pay tables. A test that
prices every classification of every table (published rates, the snapshot, the pay guide) walks
three times the rows on an award with three adult tables. Raise the limit in the test that needs it,
with a comment giving the award and the row count, rather than raising the suite's default.
