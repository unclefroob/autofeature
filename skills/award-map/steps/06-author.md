## Step 6: Author, burning the list down

One file at a time, in the order of the `PARTS` list in `scripts/rules-load.sh`,
which is the one list of the files an award can have. After each file:

```bash
af-award-build <CODE> && af-award-db local -- npm run closure -- <CODE>
```

and record the new balance. A build that refuses prints the loader's reason and
leaves the database in use as it was.

**Run the tests that read this award after each file, and the whole suite after
each group of files and before each push**, compared by name with Step 0's
baseline:

```bash
af-award-db local -- af-run --kind tests --log .autofeature/logs/step6.log -- npx vitest run \
  --reporter=default --reporter=json --outputFile.json=.autofeature/logs/step6.json
af-award-failures .autofeature/logs/baseline-test.json .autofeature/logs/step6.json
```

The whole suite takes about 15 minutes, runs one file at a time against one
database, and must not be run twice at once. An earlier loop ran only the load and
closure, and pushed a commit with five failing tests because closure was green.
Closure measures the ledger; the suite measures everything the ledger does not.

### Which files, and the ones that get forgotten

Closure asks about clauses, rates and allowances. **It does not ask about these,
and an award without them still reads `IMPLEMENTED`.** Fast Food did, holding 2 of
the 102 labels it needed, 4 of 12 terms and 49 of 112 record questions:

| File | What is lost without it |
|---|---|
| `clause-labels.sql` | findings, refusals and screens that name no clause |
| `figures.sql` | a figure the engine applies refuses, or its source is not shown |
| `award-terms.sql` | behaviour the engine keys by award: overtime meals, split shifts, leave in advance, deductions |
| `evidence.sql`, `evidence-kinds.sql` | the agreements, notices and copies the award makes the employer keep |
| `toil.sql`, `higher-duties.sql`, `leave-loading.sql`, `public-holidays.sql`, `leave-agreements.sql` | the clause is read and nothing acts on it |
| `src/rules/readings/<CODE>.ts` and `short/` | an open question answered for the customer without asking |
| `src/rules/clause-control.json` | an applied clause the customer cannot change or switch off |
| `test/witnesses/<CODE>/` | an option nobody has shown to change an answer |

`af-award-compare <CODE>` (Step 5b) is the check on all of them. Run it as each
is finished and watch the number fall.

**A note describes what the engine does, so test it before writing it.** Notes
saying "the engine does not price this" outlived the change that priced it, on
three awards, and were then read as the reason to leave a clause alone. Any note
that says what the engine does or does not do is written after running it.

Rules for every row, without exception:

- cite the clause in `clauses`
- transcribe the award's own sentence into `clause_text`, from the fetched text,
  never from memory
- put the reasoning in `note`, including anything deliberately not modelled and
  which direction that errs in
- where a choice over-reports or under-reports, **choose to over-report a breach
  and over-report overtime**, and say so, because under-reporting overtime is
  under-paying
- `penalty_description` and allowance names copied verbatim from Step 3

Coverage files carry `source = 'award_text'` on every row somebody opened, a
substantive note on every row, and no inherited statuses. The dispositions file
goes last and stamps `Pending:` or `By design:` on every residual.

**Every `Pending:` says which existing channel will carry the fact it is waiting
on** — `employee-facts`, a `RequiredInput` group, or neither. One sentence in the
note. See `${CLAUDE_PLUGIN_ROOT}/awards/data-requirements.md`; it introduces no new
mechanism, because the service already has both channels and the product already
renders both.

`neither` is the answer that matters: it means the product holds no record the
fact could attach to, so the clause needs a product change and not just
modelling. MA000003 has two — cl 20.2(b)–(d) needs rostered start and finish
times `Shift` does not carry, and cl 29 needs a roster change history the service
is never given.

A `Pending:` with no such line is not a backlog item, and a backlog nobody can
total is what let one award ship 114 of them behind eight green zeroes.

A note is also not substantive if it is short. `verify.ts` check 9 asks whether
the stored `clause_text` appears in the award's text, which a seven-character
fragment satisfies trivially — `"below 0"`, `"further"`, `"in excess of"` all
passed. Transcribe a whole contiguous passage that carries the rule's meaning on
its own, not the few words that happen to be unique. Where the two awards
mapped so far disagree, the ratio is 343 characters average against 30.

`award-text.sql`, where an award has one, then replaces the hand-typed `clause_text` with the award's own
words out of `fwc_clause`, which is the mechanised version of the check a human
would do by eye.

Fan out authoring across independent files where it is safe (allowances, leave,
termination and evidence do not interact), on **sonnet**. Keep `rules.sql` and the
coverage family in the orchestrator's own context, because they are where the
judgement from Step 4 gets spent.

**Writing agents are `autofeature:award-author`.** Its header gives each one its
own working copy, and its first step links the uncommitted `data/raw` folder from
this checkout (pass `Main checkout:` with this repo's path). Four authoring agents
were once launched into one shared tree and each reported "another session is
editing this tree", which was its three siblings. Each author commits on its own
branch. Merge those branches here one at a time and run the checks after each.
Give each the base's name from Step 1 (`Base database:`), so it builds its own
copies with `af-award-build <CODE> --base <name>` and never loads into yours.
The authors' working copies sit inside this repo under `.claude/worktrees/`, where a
test run in this checkout can pick up their copies of the tests too. Once a branch is
merged, remove its copy with `git worktree remove <path>` (never forced) before the
next full run.
