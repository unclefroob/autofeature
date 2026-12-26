## Step 3: Close, one clause at a time

For each clause in the agreed order. One clause, one commit, so an interrupted
run leaves the award in a state somebody can read.

Authoring rules are `award-map` Step 6's, unchanged, and are not restated here.
The ones that bite most often:

- cite the clause in `clauses`, and remember `rule_condition.clauses` is a
  **scope, not a citation** — a bare parent clause there makes every condition
  invisible and the award prices nothing
- transcribe a whole contiguous passage into `clause_text`, from the fetched
  text, never from memory. Where two awards disagree the ratio is 343 characters
  against 30, and the short ones produced twelve false findings in one
  verification run
- where a choice over- or under-reports, **over-report the breach and over-report
  the overtime**, and say so in the note

After each clause:

```bash
af-award-build <CODE> && af-award-db local -- npm run closure -- <CODE>
```

and the tests that read the clause. Then the whole suite before each push, in the
logged JSON form from Step 0, compared with `af-award-failures`. It takes about 15
minutes. An earlier loop ran only the load and closure and pushed a commit with five
failing tests, because closure was green and nobody re-read the suite.

**A clause is not closed until a person can use it.** If it needs an input, a record
or a choice, name the screen that carries it (`award-map` Step 7.7). And check the
other awards for the same words: `af-award-compare` lists them.

### The other awards may not move

`npm test` includes `test/snapshot.test.ts`, which re-prices every mapped award's
cross-product. A failure there is not this award's tests failing — it is this
award's work changing what a DIFFERENT award tells an employer.

That is the specific risk of this command over `award-map`: closing a gap usually
means touching something shared. A new condition kind, a widened vocabulary, a
column, a fix in the engine that another award's rules also reach.

Treat every changed line as a defect until shown otherwise. If the old answer was
genuinely wrong and this work fixed it, regenerate that award's fixture and say
in the commit which answers moved and why. **Never regenerate to make the suite
quiet** — the diff prints every combination with its before and after so it can
be read, and regenerating without reading launders the change into the baseline.

### Fanning out

Independent files can be authored in parallel on **sonnet** — allowances, leave,
termination and evidence do not interact. `rules.sql` and the coverage family
stay in the orchestrator's own context, because that is where the judgement is
spent.

**Writing agents are `autofeature:award-author`** (award-map Step 6 says how to
brief one and merge its branch). Four authoring agents were once launched into
one shared tree and each reported "another session is editing this tree", which
was its three siblings.
