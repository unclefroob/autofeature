## Step 4: Confirm — HARD CHECKPOINT

```bash
npm run rules:load && npm run verify && npm run closure -- <CODE> && npm test && npm run typecheck
for a in <every other mapped award>; do npm run closure -- "$a"; done
```

Same limits as Step 0: wrap it in `timeout` (30 minutes), send it to a log, read the end of the log
afterwards, and treat `exit=124` or `exit=137` as `orchestrator/run-limits.md` says.

Required:

- `<CODE>` **IMPLEMENTED**, or `Pending:` reduced to items that are all `neither`
  — work that belongs in another repo — with each one named
- every other award's closure **unchanged from Step 1**, verbatim
- the suite green with no fewer tests than the Step 0 baseline
- every snapshot clean, or every diff explained

### Verification is part of this step, not a recommendation after it

**Closing a backlog invalidates the verification it had.** Every clause built in
Step 3 added predicate rows nobody has re-derived, so `closure`'s correctness
verdict reads `STALE` — or `NEVER VERIFIED` — the moment the first clause lands.

So **run it here**:

```
/autofeature:award-verify <CODE>
```

then fix what it finds and record the run, which `award-verify` Step 5 does.

This used to say "treat award-verify as the natural next command", and that one
word — *next* — is why every run of this command ended with an outstanding item.
A step that RECOMMENDS the last step guarantees the work is never finished, and
the person who asked for no gaps gets a report with a gap in it. `Pending: 0` and
`STALE` is not a closed award; it is a coverage number with the correctness
question still open, which is the same overstatement as the word "closed" three
verdicts ago.

Scope it if the full run is too much — `clauses:` limited to what Step 3 touched
is a real result and the record says so. What is not acceptable is finishing with
the verdict unread.

Then the report, which is a decision for a person and not a summary:

1. What this award now does that it did not.
2. What it still does not, and which category each remaining item is in.
3. Which other repo's work is now unblocked, or newly required.
4. **What was not checked**, quoting `closure`'s correctness line verbatim. This
   command builds and guards against regression. It does not re-derive a single
   predicate from the award's words — a rule closed here can be wired to the
   wrong day of the week and pass everything above.
