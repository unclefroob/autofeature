## Step 2 to 4: Enumerate, index and partition, in one script

```bash
af-award-clauses <CODE> [--sections 15,16,B] [--group-size 40] [--prod]
```

The citation index searches `test/` and `src/` once per clause, so give the Bash call `timeout: 600000`.
The script writes everything to `.autofeature/awards/<CODE>/clause-audit/` in the service and prints a
short summary. It stops (exit 3) when the award has no clause text loaded: zero clauses means
`npm run award:fetch` and `npm run award:load` have not run for this award. There is no audit to do,
not "no gaps" but *no enumeration*, which is the same distinction the whole command is about. Say so
and stop.

What it does, and the rules each part holds:

- **The award's own enumeration is `fwc_clause`**, Layer A, mirrored from the Commission and never
  edited. Not the coverage ledger, which is a transcription and is smaller.
- **Two ledger numbers, printed before anything is spent.** `clauses with no ledger row` is the ledger's
  blind spot stated as a number: clauses of the published award its completeness check cannot report on,
  because that check counts its own rows. On MA000004 it is 111 of 332. `ledger rows with no clause` is
  the same error pointed the other way: a disposition about a clause the award does not have, which
  usually means a renumbering landed and nobody noticed. Report both in Step 6 whatever the auditors
  find.
- **The rule tables are discovered, not listed.** `award-verify` works from a fixed list of nine, and a
  stale list is how `rule_break_entitlement` came to be read by nothing and reported as skipped by
  nothing. A command whose purpose is finding what nothing points at cannot afford its own version of
  that hole, so the script asks the database which `rule_*` tables cite a clause, in a `clauses` column
  or (as `rule_span_limb` does) a single `clause`. A rule table created tomorrow is in this audit
  tomorrow.
- **A citation is stripped to its clause** (`15.7(b)` counts for `15.7`, the granularity `fwc_clause`
  numbers at); without it every paragraph-level citation matches nothing. **`clause_text` is dropped
  from every rule row**, because the auditor already holds the award's own words.
- **The test-citation index is a hint, and the workflow tells every auditor so.** It matches `cl 15.7`
  and `clause 15.7`, with a trailing check so `cl 15.1` does not match `cl 15.10`. The first line it
  returns for MA000004's cl 10 is a sentence in a block comment saying cl 10 is a heading; a run that
  counted hits would report the award far better covered than it is. `suites.tsv` holds every
  `describe`/`it`, so an auditor can resolve a citation to an assertion or show there is none.
- **Groups are whole top-level sections**, packed up to `group-size:` clauses, because judging a
  sub-clause without its siblings is how a container heading gets read as an obligation. A section
  larger than the group size is not split: a schedule's classification definitions are judged against
  each other or not at all.
- **`sections:`** filters the clause list before partitioning, and the summary says the rest of the
  award was not audited.

The summary ends with the checks this command relies on, each PASS or FAIL: `clauses.json` has one
record per clause of the award; the group clause ids, concatenated, equal the clause list exactly; every
group file was written; and every requested section exists. A partition that drops a clause produces an
audit that never knew the clause existed, which is precisely the state the sixteen gaps were in. Any
FAIL stops the run (exit 3). Do not start the workflow on it.
