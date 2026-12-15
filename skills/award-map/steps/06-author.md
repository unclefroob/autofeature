## Step 6: Author, burning the list down

One file at a time, in `scripts/rules-load.sh` order (`service-conventions.md`
has the list). After each file:

```bash
npm run rules:load && npm run closure -- <CODE> && npm test
```

and record the new balance. The suite inside that chain is a slow command, so run the chain under
`timeout`, into a log, with `timeout: 600000` on the Bash call, as `orchestrator/run-limits.md` sets out
(the Step 0 example shows the form).

**`npm test` is in that chain deliberately.** An earlier loop ran only
`rules:load && closure`, and a mapping run pushed a commit with five failing
tests because closure was green and nobody re-read the suite count. Closure
measures the ledger; the suite measures everything the ledger does not, including
every existing test that quietly assumed this service had one award in it.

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

`award-text.sql` then replaces the hand-typed `clause_text` with the award's own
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
The authors' working copies sit inside this repo under `.claude/worktrees/`, where a
test run in this checkout can pick up their copies of the tests too. Once a branch is
merged, remove its copy with `git worktree remove <path>` (never forced) before the
next full run.
