## Step 3: Read the shape of the extract

What the Commission actually publishes for this award, which is the universe axes
3 and 4 enumerate. Pure SQL, no judgement:

```sql
-- The clause tables that carry rates, and who each is headed for.
SELECT DISTINCT clauses, clause_description
  FROM fwc_penalty WHERE award_code = '<CODE>' ORDER BY clauses;

-- Every named condition, per clause.
SELECT clauses, penalty_description, count(*) AS rows
  FROM fwc_penalty WHERE award_code = '<CODE>' AND is_heading = false
 GROUP BY 1,2 ORDER BY 1,2;

-- Classifications, and whether juniors are published for every level.
SELECT employee_rate_type_code, classification, classification_level, count(*)
  FROM fwc_classification WHERE award_code = '<CODE>' GROUP BY 1,2,3 ORDER BY 1,3,2;

-- Allowances, both kinds.
SELECT 'wage' AS src, allowance FROM fwc_wage_allowance
 WHERE award_code = '<CODE>' AND is_heading = false
 UNION ALL SELECT 'expense', allowance FROM fwc_expense_allowance
 WHERE award_code = '<CODE>' AND is_heading = false ORDER BY 1,2;

-- Anything the Commission has NOT priced, which decides whether this award can
-- be mapped without deriving figures.
SELECT clauses, count(*) FROM fwc_penalty
 WHERE award_code = '<CODE>' AND is_heading = false
   AND penalty_calculated_value IS NULL GROUP BY 1;
```

Record the answers verbatim in the state file. Condition names are matched
**exactly** later, em dashes and curly apostrophes included, so they get copied
from here and never retyped.

Also check "What is NOT yet award-agnostic" in `service-conventions.md` against
what this award needs, in particular whether its classification levels are plain
integers. The list of level numbers is what the staff form offers, so an award
with grades or pay points shows an empty choice.

**Then check that a level number names one classification.** `classification_level` is a position
in one of the Commission's tables, not the award's level:

```sql
-- A number that names more than one classification of one rate type.
SELECT employee_rate_type_code, classification_level, count(DISTINCT classification) AS names,
       string_agg(DISTINCT classification || ' (' || clauses || ')', '; ') AS which
  FROM fwc_classification WHERE award_code = '<CODE>'
 GROUP BY 1, 2 HAVING count(DISTINCT classification) > 1 ORDER BY 1, 2;
-- And a name that is in more than one table.
SELECT employee_rate_type_code, classification, count(DISTINCT clauses) AS tables
  FROM fwc_classification WHERE award_code = '<CODE>'
 GROUP BY 1, 2 HAVING count(DISTINCT clauses) > 1 ORDER BY 1, 2;
```

On the first three awards both came back empty. On Hospitality (MA000009) three adult tables (the
general stream, casino gaming and hotel managers) shared the numbers 1 to 8, casino "Level 3" and
"Level 3A" were both 4, and the general table's level 4 was the casino table's level 6. A rate looked
up by number picked whichever row came first.

**Where either query returns a row, the classification's name, with its table, is the value
everywhere, and the number is not.** Say so in the state file. Then, from the start: a rule row
that applies to some classifications cannot say which by `classification_levels` alone, so write
down how this award's rows tell the tables apart (on MA000009, the clause group's `variant` and the
name); every request in the tests, witnesses, scenarios and the app sends the name
(`classificationName`) beside the level; and a lookup that matches more than one row refuses rather
than takes the first. A number that is unique on every award mapped before this one is not a
reason to trust it on this one: run the query.
