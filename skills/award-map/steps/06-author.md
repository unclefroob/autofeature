## Step 6: Author, burning the list down

Readings first (6a), then one file at a time, in the order of the `PARTS` list in
`scripts/rules-load.sh`, which is the one list of the files an award can have. After each file:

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

**A coverage note says WHERE the duty is met**, in one of three forms: the route or rule that does it
(a file under `src/api/routes/`, a rule kind), the row that holds it (table and key), or "the calling app does this:
<what, in the app's words>". On Hospitality a note said the engine works out the payout of untaken
time off; the payout is done by the calling app's time-off bank, and the clause audit rightly
reported a gap. "Modelled" with no place named is not a note. A note saying the engine does NOT do
something also points somewhere: the test that shows it refusing, or the place that does it instead.
Keep the app's side in one shared file, `.autofeature/awards/app-does.txt` in the service (one duty
a line, with the app file that does it), because the clause audit hands it to every auditor (Step 7.6).

### 6a. Readings, and their witnesses, before any figure

A reading is a customer choice on words open to more than one meaning
(`src/rules/readings/<CODE>.ts`, or `shared.ts` where the words are shared). Declare every one this
award needs **before** writing figures, terms or rule rows, as a sub-step of its own, and commit it:
the rows then carry the starting answer of a reading that exists, rather than a reading being fitted
to rows already written. Then the witnesses (`test/witnesses/<CODE>/`): for each option, a priced or
checked case that the option changes.

Copy the nearest award's readings and witnesses where the words are the same; on Hospitality that
held for about nine in ten. The rest are rebuilt from this award's clause, and **everything copied is
read again against this award's clause**, flags and notes above all. A record was copied as
mandatory because the sibling award had it so; this award's clause (cl 5.4) binds only an employer who
starts the process. Where two mapped awards disagree on the same words (one had it required, the
other optional), that is a finding: say which is right by the clause, fix the wrong one as a shared
fault (Step 4), and do not pick whichever was copied first.

### Generated, never typed

The readings inventory, the id lock, coverage rows, `clause-control.json` entries and figure lists
are generated from the service's own registries (`readingsForAward`, `catalogueFor`, the fact
registry, `rule_coverage`), with a small script run through `af-award-db local -- npx tsx <file>`,
and its output written into the file. A hand-typed list drifts from the registry it copies on the
first change, and the test that compares them then fails for a reason nobody can see.

- Keep those scripts, the test database and its data on disk (a folder beside the repo, or under
  `.autofeature/` in it), never in a RAM temp folder: `/tmp` can be memory, which a full suite run
  and a database fill, and a restart empties.
- **After every migration**: build again (`af-award-build <CODE>`; `af-award-db` warns on every call
  while the copy in use lacks a migration file it can see) and regenerate the test seed
  (`npm run seed:regenerate`, Step 8 says how), because the suite's database is restored from the
  seed, not from the migrations.

### A term changed on an award that is already in production

A row in the award's own file reaches a fresh database. A database that already has the award's
rules (production, and every local copy made from the committed seed) gets only migrations. So a
term added or changed on an award **already loaded in production** owes both: the row in that
award's file, and a migration that adds it, written to run twice and guarded so it touches only a
database where that award's rules have been loaded (`WHERE EXISTS (SELECT 1 FROM rule_load WHERE
award_code = '<OTHER>')`). Not `instrument`: every award's row is there whether it is mapped or not,
so a migration guarded on it puts Restaurant's terms into a database that never loaded Restaurant,
and Restaurant's first load there is refused ("already has rows"). A term of the NEW
award needs only its file: it reaches production by its first load.

### Shared wording names no award

Before the first full test run, search the shared code for award names in text a person reads:

```bash
git grep -nE "General Retail|Fast Food|Restaurant|Hospitality|MA0000[0-9]+|MA000119" -- src ':!src/awards' ':!*test*'
```

A note in shared pricing or roster code that says "For General Retail that is ..." is shown on every
award's answer. Each hit becomes the award's own clause and words, read from its row, or is removed.
`af-award-compare`'s `CODE` list finds code that branches on award codes; this finds the sentences.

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

**Writing agents are `autofeature:award-author`**, and parallel authors are set up before any is
started. Four authoring agents were once launched into one shared tree and each reported "another
session is editing this tree", which was its three siblings. On Hospitality four ran at once and
merged cleanly once these four things were in place:

1. **An exclusive list of clauses and files each.** Write `.autofeature/awards/<CODE>/authors.json`,
   `[{ "part", "clauses": [...], "files": [...], "migration": "<number>" }]`, and check in code that
   no clause and no file is in two parts. A clause in two parts is written twice, two ways, and the
   second merge silently picks one.
2. **A migration number each**, assigned now: the next free numbers after the highest in
   `db/migrations/`. Authors who each take "the next number" all write the same one; the files then
   run in an order nobody chose, and each author's schema-drift test passed against a schema without
   the others' changes.
3. **A working copy each, at the commit this branch is on now**, with what the build needs and git
   does not hold. Commit first, then for each part:

   ```bash
   af-worktree new <code>-<part> --repo <service> --from HEAD --branch award/<code>-<part> --link data/raw
   ```

   It starts at exactly this commit (a copy made from `origin`, or by the harness from another
   folder, is missing everything not yet pushed, which on a mapping is everything), links
   `node_modules` and the ignored `.env`, and prints `READY path=...`. Pass that path as `Working
   copy:` and the commit as `Start commit:`; the author checks it is there before writing.
4. **One test lock for everyone.** Each author has its own database copy, but the suites share the
   machine, and several at once starve each other into time-outs that read as failures. Every test run,
   in every working copy and in this one, goes through the same lock file in this checkout:

   ```bash
   flock <service>/.autofeature/run-state/test.lock af-award-db local -- af-run --kind tests ... -- npx vitest run <files>
   ```

   Pass the path as `Test lock:`. `flock` waits its turn; `af-run`'s limits start once it has it.

Give each the base's name from Step 1 (`Base database:`), so it builds its own copies with
`af-award-build <CODE> --base <name>` and never loads into yours, and `Main checkout:` with this
repo's path. Each author commits on its own branch. Merge those branches here one at a time and run
the checks after each. Once a branch is merged, remove its copy with `af-worktree remove
<code>-<part>` (never forced) before the next full run, so no test run here picks up a copy of the
tests in another working copy.

### Before Step 6 is done

- every reading declared and witnessed (6a), its inventory and lock generated
- `af-award-compare <CODE>` reads `ALL SETTLED`, each reason read against the clause it cites (Step 5b)
- every person-level fact of this award has its question words and its place on the staff question
  list, and Step 7.7a's table has a row for each (Step 7.7 says why this comes now)
- the tests that list the mapped awards were widened in one pass (Step 5c)
- the whole suite compared by name with the baseline, through the test lock
