## Step 5: Stand up the closure axes — the work list

Now, and not before, build the thing that decides when this is finished.

**5a.** Parameterise `test/coverage.test.ts` by award. It currently hardcodes
`AWARD`, `CLAUSES` and `SUBCLAUSE_COUNT`. Move retail's inline `CLAUSES` and
`SUBCLAUSE_COUNT` into `src/awards/MA000004/enumeration.ts` — **preserving the
comments that state their provenance and why they are hardcoded**, since those
comments are the reasoning this whole command is built on — then have the test
read `enumeration.ts` per award and run its describes for each award directory
found under `src/awards/`. Keep every existing assertion. The MA000004 run must
stay identical.

**5b.** Parameterise `test/golden/published-rates.test.ts`. It hardcodes
`AWARD = "MA000004"` and a `shiftFor()` switch keyed on retail's condition names.
Move the condition-to-test-shift mapping into the award directory so each award
supplies its own, and have the suite walk every mapped award. This is the
answer-key suite, and the README's claim that it picks a new award up on its own
is not true until this is done.

**5c.** Write `scripts/closure.ts` and the `closure` npm script. It takes an award
code, runs all eight axes from `gap-axes.md` against the live database, prints the
table in that file's format, and exits non-zero when any axis is open. Axes 3, 4,
6 and 7 already exist as queries in `scripts/verify.ts` and `test/reachable.test.ts`
— reuse them, do not re-implement them. Axis 7 is service-global rather than
award-scoped (an engine's route either exists or it does not); run it as-is under
every award's report rather than trying to filter it per award.

**5c-bis.** Any test that assumes this service has exactly ONE award will now
fail, and those are not in the two suites above. `api.test.ts` asserted
`/v1/awards` returns a list of length 1; a second priceable award broke it,
correctly. Fix them by asserting the SET rather than the count, so the test does
not need editing again the next time an award is mapped.

**5d.** Run it. `npm run closure -- <CODE>`.

It will report nearly everything open, because nothing is modelled yet. **That
output is the work list.** Save it to the state file as the opening balance. From
here the number can only go down, and a step that does not move it is a step that
did not do anything.

Also run `npm run closure -- MA000004` and confirm it is closed. If the
parameterisation broke retail, fix that before writing a line of the new award.
