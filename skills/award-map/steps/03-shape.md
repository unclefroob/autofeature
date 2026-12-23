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
