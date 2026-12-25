## Step 8: Closure run and review pack — HARD CHECKPOINT

(In `mode:unattended` the checks below run in full and the decisions go into the review pack. See Args in the main file.)

```bash
af-award-build <CODE>
af-award-db local -- npm run verify
af-award-db local -- npm run closure -- <CODE>     # and for every other mapped award
af-award-compare <CODE>
npm run typecheck
# then the whole suite, in a checkout and on a database of its own (below), compared by name:
af-award-failures .autofeature/logs/baseline-test.json .autofeature/logs/suite-<short sha>.json
```

Run the suite with `timeout: 600000`, or in the background if it is likely to take longer. A run that
timed out or went silent is handled as `orchestrator/run-limits.md` says; one that finished with
failures is judged by `af-award-failures`. A test renamed or replaced on purpose is explained, one
line each, in `.autofeature/awards/<CODE>-gone.tsv` and passed with `--gone`; a new failure is fixed.

**The whole suite runs in a checkout of its own, on a database of its own, on the commit being
shipped.** The suite takes most of an hour on an award this size, and run in the working checkout it
reads files that change under it and a database the next build replaces. So:

```bash
af-worktree new <code>-suite --repo <service> --from HEAD --branch award/<code>-suite --link data/raw
# a copy of the seed database for it alone, named for the commit
af-award-db local -- psql_query "CREATE DATABASE award_suite_<short sha> TEMPLATE <the test seed database>"
# in that checkout, with DATABASE_URL naming that copy in the SAME Bash call, through the test lock:
flock <service>/.autofeature/run-state/test.lock af-run --kind tests --cwd <suite checkout> \
  --log .autofeature/logs/suite-<short sha>.log -- npx vitest run --reporter=default \
  --reporter=json --outputFile.json=<service>/.autofeature/logs/suite-<short sha>.json
af-award-failures .autofeature/logs/baseline-test.json .autofeature/logs/suite-<short sha>.json --gone .autofeature/awards/<CODE>-gone.tsv
```

`af-award-failures` compares by test name, so the checkout's path does not matter. It prints three
lists: new failures, tests in the baseline that did not run now (a renamed test needs its line in the
`--gone` file, saying what replaced it), and the ones fixed. Every commit after a run invalidates it:
the run that counts is the one on the last commit, so run it again there, and say in the review pack
which commit it ran on.

**Done is all of these, on the commit being shipped. Anything else is not done**, and the report says
which one is open rather than describing the run as nearly finished:

| Check | Done |
|---|---|
| `closure`, coverage | `IMPLEMENTED` |
| `closure`, correctness | `VERIFIED`, every predicate row, 0 real findings open |
| `closure`, audit | `AUDITED`, every clause of the award, 0 gaps, 0 mismodelled |
| `award-scenarios` | 0 engine defects; each ambiguous one explained |
| `af-award-compare` | `ALL SETTLED`, each line with its reason |
| Step 7.7's table | no empty cell; the screens driven and pictured |
| the suite | `GATE PASSED` by name, in the engine, the app and the manager |
| every other mapped award | `closure` word for word as at Step 5, and no snapshot moved unexplained |

Until 23 December 2026 this step asked for closure, the wording check and the suite. Fast Food met
that, and was then found to underpay in three places and to lack most of its labels and records.

### Recorded files this award joins

Each is written from the committed rule files, and each has a test that goes stale without it:
`npm run snapshot -- <CODE>`; the pay samples (`npm run au:record`, after adding the award to
`test/au-regression/corpus.ts`; it records only from a clean checkout and goes in a commit titled "AU
CHANGE"); and the seed.

**Recording the pay samples again re-records every award already shipped**, and the new award's
shared work moves a lot of their wording (a note now names each award's clause). Before committing:

```bash
af-award-au-diff            # from the service folder, after npm run au:record
```

It sorts every field that moved into money, wording, stamp (a version hash) and other, prints an
example of each money and other line, and exits 3 if any money moved or a case went. Commit the
re-recording **on its own**, with the tool's last line in the message ("No dollar figure moved: ...")
and one sentence on each `other` line. A money line is not committed with the re-recording at all: it
is a change to what an award in production pays, and goes back to Step 8's snapshot rule, with its
cause and its own commit. On Hospitality 1,413 cases moved, all of them wording or stamps but one new
customer-choice record on General Retail, and the statement was what made the commit reviewable. The committed seed has no text for this award, so its new source is a dump of
the Step 1 base: `npm run seed:regenerate -- --source <dump of the base> --dump
db/seed/award-snapshot.dump`, into an empty database, with PostgreSQL 16's tools. A test that used this
award as its example of one never mapped or never audited needs a different example.

### The already-shipped awards must price exactly what they priced at Step 0

`npm test` includes `test/snapshot.test.ts`, which re-prices the cross-product
for every mapped award and compares it against the fixtures committed at Step
0.4b. A failure there is not the new award's tests failing — it is the new award
having changed what an award **already in production** tells an employer.

That is the failure mode the rest of this pipeline cannot see. Every other check
here is scoped to the award being mapped: the axes enumerate its clauses, the
scenario suite prices its shifts, `award-verify` re-derives its predicates. None
of them look at the other award, and the other award's own tests only cover the
combinations somebody thought to write down. A mapping run touches shared
things — the engine, the schema, the closed vocabularies, the loaders — and the
combination that moves is, by construction, the one nobody asserted.

**Treat every changed line as a defect until shown otherwise.** For each one,
name the shared change that caused it and say whether the old answer or the new
one is right:

- **The old answer was wrong and the new award's work fixed it.** Legitimate.
  Regenerate the fixture, and say so in the commit and in the review pack — a
  silently corrected figure is a figure somebody was paid on.
- **A rate rise or a variation landed in the extract.** Legitimate, and it should
  have moved at Step 0.4b rather than here. Resolve why it did not.
- **Anything else.** A regression in a live award. Fix it before the checkpoint.

The one thing never permitted is regenerating the fixture to make the suite
quiet. The diff prints every changed combination with its before and after
precisely so it can be read rather than counted, and a snapshot regenerated
without reading it is worse than no snapshot, because it launders the change
into the baseline.

**`closure` exits 1 while any `Pending:` remains, or while the wording check is
missing or out of date. That is the gate working, not a failure of the command.
It does not exit 1 for a missing clause audit: read its `audit` line.**

IMPLEMENTED is the outcome. ACCOUNTED is a step — it tells you the backlog you
are holding is complete rather than a floor, which is worth knowing and is not a
result. `gap-axes.md` has the reasoning.

**And IMPLEMENTED is only the COVERAGE verdict.** `closure` prints a second one,
correctness, read from `verification_run`, and it says VERIFIED with its date and
scope, STALE, or NEVER VERIFIED. Step 7.5 writes that record; if Step 7.5 was
skipped, the review pack leads with `NEVER VERIFIED` and the sign-off is a
decision to ship modelling nobody has independently re-read.

That is a legitimate decision and it is not the default. It is also why the exit
code is non-zero on an implemented-but-unverified award: zero is the strongest
"done" this prints, and coverage alone has never earned it.

Shipping an award that is accounted but not implemented is a legitimate decision
— retail ran in production for months at `Pending: 1`. It is a **decision**,
taken by a person, stated in one plain sentence at the top of the review pack:
what this award does, what it does not do yet, and how many clauses are waiting.
It is never the default and never silent.

### The count is the wrong criterion

`Pending: 1` shipped safely and `Pending: 114` obviously should not, but the
number is not what separates them. Two awards could sit at 50 apiece with one
safe and the other dangerous.

What separates them is **how each gap fails**:

- **It refuses visibly.** The rule returns `unevaluated`, or the engine raises
  rather than answering. The caller knows they did not get an answer. Safe at any
  count — this is the whole reason the service refuses instead of returning zero.
- **It errs toward over-reporting.** A breach flagged that the award permits,
  overtime counted generously. Annoying, arguable, and it never takes money off
  an employee.
- **It silently under-reports.** The rule simply does not fire, so the figure
  comes back complete-looking and low. **Nobody notices, and it is somebody's
  wages.**

**Any `Pending:` in the third category blocks the ship, at any count. Nothing in
the first two does.** That is the rule, and it is why one award shipped at 1 and
another must not at 114 — retail's single pending item is about which NES
entitlements to surface, and it cannot underpay anyone.

**Apply it per row, and describe the result per clause.** The row count is what
the gate reads; the clause count is what a person can act on. In the mapping that
produced this rule, 114 pending rows fell across 27 clauses — Schedule C alone
contributing ten of them for one supported-wage implementation — so "114" was
never a workload and saying it as though it were is the same overstatement as
"closed", pointed the other way.

Run it against the ledger. Exactly three of those 114 said they under-pay:

```
cl 10.9   time beyond the agreed hours is overtime. UNDER-reported without
          the agreed pattern, which under-pays
cl 20     cl 20.2's remaining limbs ...
cl 20.2   the limbs keyed to rostered start and finish ...
```

Three rows, in two clauses, sharing one cause — the agreed pattern and the
rostered times. That is a shippable scope, and it was invisible while the
conversation was about the number 114.

The sentence a decision can be made from is *"27 areas unbuilt, 2 of which can
silently under-pay, both waiting on the same product change"* — not a count.

### A `Pending:` that does not state its direction is a blocker

Step 6 requires every note to say which way its omission errs. Of the 114 above,
**3 stated it and 111 did not** — so the criterion could only be applied to 3% of
the backlog, and the rest had to be read one by one.

An unstated direction is not "probably fine". It is a gap nobody has classified,
and it blocks until somebody does. This is cheap to fix at authoring time and
expensive to reconstruct months later.

Then emit `.autofeature/awards/<CODE>-review.md`, for a person who knows the
award and not SQL:

- the table of eight checks above, each with its result, then the closure table
- **every rule row, with its clause reference and the award's own words beside
  it**, grouped by clause, so the whole reading can be reviewed by reading one
  column
- the Step 7.5 semantic-verification summary — rows checked, any table skipped
  for lack of a schema, every confirmed defect and how it was resolved, every
  cleared disagreement
- **both verdicts, in the first screenful** — accounted yes/no, implemented
  yes/no, and if not implemented the `Pending:` count and one plain sentence
  saying what the award does and does not do yet. A pack that opens with a
  green table and buries a 69% backlog in a tally is read as a stronger claim
  than the work supports
- the coverage tally, and every `Pending:` and `By design:` residual with its
  reason
- **the `Pending:` residuals grouped by what carries them, with counts** —
  how many need modelling alone (`employee-facts` or a `RequiredInput` group)
  against how many need a product change first (`neither`). The last number
  goes first: it is the only part of the backlog that cannot be burned down
  inside the compliance service. See `awards/data-requirements.md`
- the refusal ledger from Step 4, meaning what this award cannot say and why
- Step 7.7's table of what each input is entered on, with the screenshots
- every customer choice this award offers, the answer it starts from, and what
  the other answer does
- what `af-award-compare` found that was settled rather than built, with reasons
- what is `derived` rather than `published`, with the clause that justifies it
- source provenance: award text URL, retrieval date, compilation date, checksums,
  and the workbook release
- the assumptions, in the `notes` style the service already uses, each stating
  which direction it errs in
- **shared changes that reach the awards already shipped**: each change to shared code, schema or a
  sibling's file this run made, the awards it reaches, and whether money moves on any of them (from
  the snapshot and `af-award-au-diff`, not from reading the change)
- **reloads owed**: every award whose rules must be loaded again in production for this release, with
  the migration or file that needs it (Step 9.5 does them; this is the list it works from)
- **defaults the owner must confirm for this award**: every customer choice's starting answer and every
  assumption a person has to agree to before a customer relies on it
- **faults left open**, by clause: each medium or low real fault from Step 7.5 not fixed, and each
  shared-code suspicion from Step 4 not yet run, with who it underpays or "nobody"
- **inputs with no screen yet**, by name, from Step 7.7a, each with what the engine does without it.
  Say plainly that these are not entered anywhere today

**Stop and present the review pack to the user.** This is a hard checkpoint in
`mode:automated` too — closure and a passing suite are evidence a mapping is
mechanically sound, not a claim that it's fit to be relied on. Say so plainly in
the presentation: this raises confidence, it is not a compliance guarantee, and
a business relying on it should have a qualified person, an award-interpretation
lawyer or a Fair Work consultant, review the pack before it's treated as
authoritative. Do not proceed to Step 9 without the user's go-ahead.
