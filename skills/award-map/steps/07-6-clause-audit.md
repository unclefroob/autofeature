## Step 7.6: The clause audit

Steps 5 to 7.5 start from something this run wrote. This starts from the award:
for every clause the Commission published, what points at it? It is the only check
that reads the `By design:` and `not_applicable` notes against the clause's words,
and the only one that finds a clause marked `modelled` that nothing implements.

Commit first, then run `/autofeature:award-clause-audit <CODE>`. It ends by
recording the run (`npm run audited`), which `closure` prints as its third
verdict, `audit`.

What comes back:

- **gap**: nothing implements it. Build it, or give it a disposition a person
  would accept.
- **mismodelled**: fix it, then Step 7.5 again for that clause.
- **modelled, no test**: write the test. On Fast Food this was three clauses
  after everything else was green.
- **not applicable on a clause about money or rostering**: read the clause again
  yourself. This is the verdict most likely to be wrong.

Fix, then audit again, and record **that** run. A record made before the fixes
describes an award that no longer exists. It is done when the whole award has a
verdict and there are 0 gaps and 0 mismodelled.
