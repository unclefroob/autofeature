## Step 2: Repair the ledger until the backlog is countable — HARD CHECKPOINT

Two passes. Neither builds anything; both change what "114 items" means.

### 2a. Every residual on a structured clause names its limb

```bash
npm run closure -- <CODE>     # axis 8 lists them
```

A clause whose own text runs `(a)`, `(b)`, `(c)` and whose note says only "needs
the agreed pattern" cannot be told from a clause with one limb of six open. The
limbs are where an under-payment hides, one level below where the sub-clause axis
stops looking.

Rewrite each note to say which limbs are modelled and which are not:

> `Pending:` cl 20.2 — the 38-hour and 11-hour limbs are modelled. The
> five-days-in-a-week limb and the three limbs keyed to rostered start and finish
> times need the agreed pattern.

**This pass moves items between the three categories, in both directions.** A
clause that looked like one task becomes one limb of six already done; a clause
that looked closed turns out to have an open limb that under-pays. Re-run the
Step 1 triage after it rather than trusting the order you started with.

### 2b. Every `Pending:` names what carries the fact

One sentence in the note: `employee-facts`, a named `RequiredInput` group, or
`neither`.

**`neither` is the answer that matters.** It means the product holds no record
the fact could attach to, so the clause needs a change in `shiftos-api` or
`shiftos-manager` and not in this service at all. Those are not closeable here.
Separate them, and say so at the checkpoint with the model, field and screen each
would need — a list somebody can schedule in the other repo, not a shrug.

### The checkpoint

Run it the Step 0 way (through `af-run`, the verdict line as the verdict), with `timeout: 600000` or
`run_in_background: true` on the Bash call:

```bash
af-run --kind tests --log .autofeature/logs/close-checkpoint.log -- bash -c \
  'af-award-build <CODE> && af-award-db local -- npm run closure -- <CODE>; af-award-db local -- npx vitest run \
   --reporter=default --reporter=json --outputFile.json=.autofeature/logs/close-checkpoint.json'
af-award-failures .autofeature/logs/baseline-test.json .autofeature/logs/close-checkpoint.json
```

Axis 8 at zero means the award is ACCOUNTED and the backlog is complete. Present:

- the backlog **before and after** the repair, and what moved
- the A / B / C split, A itemised in full
- the `neither` list, as work for another repo
- the proposed clause order

Stop here in `mode:automated` too. This is where a person decides what is worth
building and in what order, and it is the last cheap moment to decide it.
