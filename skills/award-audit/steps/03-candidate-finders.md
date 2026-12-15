## Step 3: The candidate finders — SQL narrows, a person reads

These do **not** produce findings on their own. They produce a short list to
read, and the reading is the finding. Say so in the report rather than passing a
regex hit off as a defect.

**A `By design:` whose reason is a fact somebody holds.** `By design:` is for a
judgement no system can make. If the reason is that a *fact* lives somewhere else,
it is probably a `Pending:` with an obvious capture — asking the employer to
assert it, with an evidence contract behind the assertion.

```sql
SELECT clause, left(note, 140) FROM rule_coverage
 WHERE instrument_id = '<CODE>' AND note LIKE 'By design:%'
   AND note ~* 'held by|does not hold|outside this service|another system'
 ORDER BY clause;
```

Read each. *"Turns on whether the employee is eligible for a disability support
pension, which is a fact held by Services Australia"* is the shape to look for:
the fact exists, somebody knows it, and nothing stops the employer asserting it.

**A note carrying several dispositions at once.** One clause, one disposition. A
note saying "this part is modelled, this part is the product's job, this part is
out of scope" is three findings wearing one row, and none of the three can be
counted — so the backlog total is wrong.

Count the SECTION MARKERS, not the characters. Length was tried as the proxy and
it does not work: the one genuinely conflated note happened to be the longest, but
ten notes between 400 and 670 characters carry exactly one disposition each and
are long because they are thorough. Thoroughness is not the defect.

```sql
-- The count has to be computed in a subquery: HAVING without GROUP BY is not
-- a filter on a per-row expression, and Postgres rejects it outright.
SELECT clause, status, markers, length_chars FROM (
  SELECT clause, status, length(note) AS length_chars,
         (length(note)-length(replace(note,'MODELLED','')))/8
       + (length(note)-length(replace(note,'OUT OF SCOPE','')))/12
       + (length(note)-length(replace(note,'THE PRODUCT','')))/11 AS markers
    FROM rule_coverage
   WHERE instrument_id = '<CODE>' AND status <> 'modelled'
) x WHERE markers > 1 ORDER BY markers DESC;
```

Extend the marker list as new ones appear; it is a smell detector, not a grammar.

**A note that could have been written about any award.** No clause number, no
figure, no term from this award's own vocabulary. Read the shortest twenty.

### Checks that were tried and rejected

Three, all rejected for the same reason: **they flagged correct behaviour.** They
are recorded here so nobody adds them back, and because the pattern is worth
recognising — every one used a cheap proxy for a property that is not cheap.

**"is modelled" on a non-modelled row.** Eleven hits on one award, all correct: a
`partial` row *should* say which part is modelled.

**A note under 40 characters.** Twenty-five hits across two awards, twenty-four
correct. `"By design: names the award"` is a better note for a title clause than
two hundred words would be, and `"The daily overtime threshold."` is the whole
truth about cl 13.5. Brevity is usually the right answer. `coverage.test.ts`
already bans notes under 20 characters, which is the real floor and catches the
genuine shrug.

**A residual note over 700 characters.** One true hit and ten false ones. Length
does not predict conflation — the notes between 400 and 670 characters each carry
a single disposition and are long because they are thorough.

The tell they share: a threshold on a count, standing in for a judgement about
meaning. Before adding a check to this file, run it against every mapped award
and read what it catches. If most hits are correct behaviour, the check is wrong,
however reasonable it sounded.
