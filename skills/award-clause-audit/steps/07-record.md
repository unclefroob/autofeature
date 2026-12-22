## Step 7: Record the run, which is not optional

`award-verify` ends by calling `npm run verified -- <CODE>`, and that step exists because a verification
whose result lived only in a markdown file was invisible to `npm run closure`, which printed
`IMPLEMENTED` identically for a verified award and a never-verified one. The same argument applies here
with the same force. Until 23 December 2026 there was nowhere to record a clause audit, and this step
said so. There is now: the service has `npm run audited`, a `clause_audit_run` table, a checked-in
manifest beside each award's rules (`src/awards/<CODE>/clause-audit.json`), and a third verdict line,
`audit`, in `npm run closure`.

**This command must not use `npm run verified`.** That record counts predicate rows re-derived from their
clauses. This command checks no predicate. Writing 332 clauses into `--rows` would make `closure` print
`correctness VERIFIED — 332 rows` for an award whose predicates nobody re-derived.

Run it through `af-award-db local --` (or `af-award-db prod --` for a production run), so the record is
written to the same database that was audited:

```bash
af-award-db local -- npm run audited -- <CODE> \
  --clauses <clauses given a verdict> \
  --gaps <gap verdicts> --mismodelled <mismodelled verdicts> \
  --sections <all | the sections: list you were given> \
  --report .autofeature/awards/<CODE>-review.md \
  --note "<one sentence a person can act on>"
```

- `--clauses` is the workflow's `clausesVerdicted`. The clauses in the award are counted by the script
  from `fwc_clause`, never passed, so a run that lost a group reads as the partial run it was.
- `--gaps` and `--mismodelled` are the counts as the run FOUND them. Do not record zero because the
  gaps were closed afterwards: fix them, run the audit again, and record that run. A record that says
  "3 gaps, closed the same day" in its note is not an audit of the closed state.
- A scoped run (`sections:`) records its sections, and the verdict quotes them back.
- If the service has no `audited` script (a checkout from before it existed), do not invent a command.
  Report the run, write it to the review file, and say in the report, in one sentence, that this audit
  is recorded nowhere the tooling can see.

The record lapses to STALE when a clause's text or a clause's coverage status changes, which is the
point: an audit is about the award and the dispositions that existed when it ran. Lengthening a coverage
note does not move it, because that is what an audit asks for.

Then check that the record reads back, with the no-argument form, which never writes:

```bash
af-award-db local -- npm run audited -- <CODE>
af-award-db local -- npm run closure -- <CODE>     # the `audit` line
```

Commit the manifest with the review file. A fresh database is seeded from it by the rules load, as
`verification.json` is.
