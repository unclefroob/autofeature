## Step 2: The mechanical checks

Each returns a precise answer with no judgement in it. Run them all; report the
count for every one, including zero, so a clean check is distinguishable from one
that did not run.


The service folder, its branch and state are already under "Where things stand" in the main file. The queries below still go through `af-award-db local`, which proves the database.

Run each query below through `af-award-db`, a script the plugin puts on the path. It finds the service,
loads `.env`, prints which database it is using and refuses anything that is not local:

```bash
af-award-db local -- psql_query "<the sql>"
```

**A `Pending:` with no capture design.** The finding this command exists for.

```sql
SELECT clause, left(note, 120) FROM rule_coverage
 WHERE instrument_id = '<CODE>' AND note LIKE 'Pending:%'
   AND note NOT ILIKE '%carried by:%'
 ORDER BY clause;
```

**A transcription too short to be verified against.** `verify.ts` check 9 asks
whether the stored text *appears in* the award's text, which a fragment satisfies
trivially — `"below 0"` and `"in excess of"` both passed it.

**This is a pre-flight for `award-verify`, not a verdict.** The real test is
whether a blind reader can derive the predicate from the text alone, and only
`award-verify` answers that — at a cost of tens of agents. Running this first is
worth it because short transcriptions produced twelve false findings in one
verification run, all of which vanished when the passages were lengthened.

Expect false positives and do not treat them as defects. A junior band reading
`"Under 16 years of age 40"` is 24 characters and completely sufficient: the band,
the age and the percentage are all present. Read each hit; the question is whether
the predicate is derivable from it, never whether it is long.

```sql
SELECT * FROM (
  SELECT 'rule_condition' t, clauses, clause_text FROM rule_condition
   WHERE instrument_id='<CODE>' AND clause_text IS NOT NULL
  UNION ALL SELECT 'rule_span', clauses, clause_text FROM rule_span
   WHERE instrument_id='<CODE>' AND clause_text IS NOT NULL
  UNION ALL SELECT 'rule_overtime_threshold', clauses, clause_text FROM rule_overtime_threshold
   WHERE instrument_id='<CODE>' AND clause_text IS NOT NULL
  UNION ALL SELECT 'rule_allowance', clauses, clause_text FROM rule_allowance
   WHERE instrument_id='<CODE>' AND clause_text IS NOT NULL
  UNION ALL SELECT 'rule_junior_band', clauses, clause_text FROM rule_junior_band
   WHERE instrument_id='<CODE>' AND clause_text IS NOT NULL
) x WHERE length(clause_text) < 60 ORDER BY length(clause_text);
```

**A residual on a structured clause that names no limb.** Axis 8 reports this and
it is worth restating here, because for an award already shipped it is the check
most likely to be non-empty. A clause whose own text runs `(a)`, `(b)`, `(c)` and
whose note says only "needs the agreed pattern" cannot be told from a clause with
one limb of six open — and the limbs are exactly where an under-payment hides,
one level below where axis 2 stops looking.

```sql
SELECT rc.clause,
       (SELECT count(*) FROM regexp_matches(
          regexp_replace(fc.text,'\s+',' ','g'),'\((([a-z])|([ivx]{1,4}))\)','g')) AS paragraphs,
       left(rc.note, 100)
  FROM rule_coverage rc
  JOIN instrument i ON i.id = rc.instrument_id
  JOIN fwc_clause fc ON fc.award_code = i.root_award_code AND fc.clause = rc.clause
 WHERE rc.instrument_id = '<CODE>'
   AND (rc.status = 'partial' OR rc.note LIKE 'Pending:%')
   AND rc.note !~ '\((([a-z])|([ivx]{1,4}))\)|limb'
   AND (SELECT count(*) FROM regexp_matches(
          regexp_replace(fc.text,'\s+',' ','g'),'\((([a-z])|([ivx]{1,4}))\)','g')) > 2
 ORDER BY 2 DESC;
```

**The award's committed snapshot is current.**

```bash
npm run snapshot -- <CODE> -- --check
```

An award shipped before `test/snapshot.test.ts` existed may have no fixture at
all, in which case one is written and there is nothing to compare — say so
plainly rather than reporting a pass. Where a fixture does exist and the check
fails, the award's priced output has moved since somebody last looked, and this
audit is how that gets found.

**An axis examining an empty universe.** `closure` prints these; repeat them here,
because a zero over nothing is the failure mode this whole method keeps finding
and it must never be reported as a pass.
