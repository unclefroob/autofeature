-- verify-rows.sql: the predicate rows /autofeature:award-verify checks, and the count they are gated on.
--
-- Run it with `af-award-verify-rows <CODE>`, which fills in the three parameters and writes the result
-- to .autofeature/awards/<CODE>/ in the service. In an interactive psql it also runs as it stands:
--   psql -v award=MA000004 -v tables= -v clauses= -f verify-rows.sql
--
--   :'award'    the award code
--   :'tables'   comma list of rule_* tables to keep, or empty for all nine
--   :'clauses'  comma list of clause prefixes to keep (15,15A), or empty for all
--
-- Returns ONE json object:
--   rows      one entry per current row with clause_text: {tbl, clause, clauseText, predicate}
--   counted   every row of this award in these tables, the same question predicateFingerprint asks
--   excluded  every counted row that is not in `rows`, each with the reason
--
-- Rules this file holds:
--
-- * One branch per table, and each branch's FROM on its own line as `FROM rule_xxx` with nothing
--   after it. test/verification-scope.test.ts in the service pulls the table names out of this file
--   with /^\s*FROM (rule_[a-z_]+)$/gm and diffs them against PREDICATE_TABLES in
--   scripts/lib/verification.ts. The two lists must hold the same tables: a table missing here is
--   not reported as skipped, it is invisible. Add a predicate table to both or to neither.
-- * The predicate object's field names match db/schema.sql exactly, because the workflow diffs
--   them field by field against what its readers derive.
-- * `rows` is the CURRENT reading only (operative_to IS NULL). A re-mapped award keeps its closed
--   historical rows alongside; verifying one of those is a separate, deliberate request.
-- * `counted` filters neither clause_text nor operative_to, so a row the service counts and this
--   command cannot read shows up in `excluded` by name instead of vanishing from a total.
WITH base AS (
  SELECT 'rule_condition' AS tbl, clauses AS clause, clause_text, operative_to,
         jsonb_build_object(
           'hour_type', hour_type, 'days_of_week', days_of_week, 'time_from', time_from,
           'time_to', time_to, 'public_holiday', public_holiday, 'ot_hours_from', ot_hours_from,
           'ot_hours_to', ot_hours_to, 'priority', priority, 'worker_type', worker_type,
           'whole_shift', whole_shift,
           -- A window row (cl 24.1's "shiftwork means a shift starting at or after 6.00 pm") decides
           -- which shifts a rate applies to and carries no rate. Without this field a reader derives
           -- whole_shift = true for it and the shipped false reads as a defect: three of MA000004's
           -- four findings on 22 December 2026 were this.
           'qualifying_window', qualifying_window,
           -- Every other column that is set on the row (who it is for, which published row it reads,
           -- rounding, a named clause for the pay line). Newer awards add such columns faster than
           -- this file names them; a reviewer who cannot see one calls a correct row a defect.
           'other_columns', jsonb_strip_nulls(to_jsonb(rule_condition) - ARRAY['id','instrument_id','clauses','clause_text','operative_from','operative_to','note','notes','created_at','updated_at','load_id','description','label','rule_key','key','source_note','clause_group_id']
             - ARRAY['hour_type','days_of_week','time_from','time_to','public_holiday','ot_hours_from','ot_hours_to','priority','worker_type','whole_shift','qualifying_window'])
         ) AS predicate
    FROM rule_condition
   WHERE instrument_id = :'award'

  UNION ALL
  SELECT 'rule_span', clauses, clause_text, operative_to,
         jsonb_build_object('day_of_week', day_of_week, 'worker_type', worker_type,
                             'time_from', time_from, 'time_to', time_to,
                             'other_columns', jsonb_strip_nulls(to_jsonb(rule_span) - ARRAY['id','instrument_id','clauses','clause_text','operative_from','operative_to','note','notes','created_at','updated_at','load_id','description','label','rule_key','key','source_note','clause_group_id']
                               - ARRAY['day_of_week','worker_type','time_from','time_to']))
    FROM rule_span
   WHERE instrument_id = :'award'

  UNION ALL
  SELECT 'rule_overtime_threshold', clauses, clause_text, operative_to,
         jsonb_build_object('employment_type', employment_type, 'daily_hours', daily_hours,
                             'long_day_hours', long_day_hours, 'weekly_hours', weekly_hours,
                             'other_columns', jsonb_strip_nulls(to_jsonb(rule_overtime_threshold) - ARRAY['id','instrument_id','clauses','clause_text','operative_from','operative_to','note','notes','created_at','updated_at','load_id','description','label','rule_key','key','source_note','clause_group_id']
                               - ARRAY['employment_type','daily_hours','long_day_hours','weekly_hours']))
    FROM rule_overtime_threshold
   WHERE instrument_id = :'award'

  UNION ALL
  SELECT 'rule_junior_band', clauses, clause_text, operative_to,
         jsonb_build_object('age_from', age_from, 'age_to', age_to,
                             'service_months_from', service_months_from,
                             'service_months_to', service_months_to)
    FROM rule_junior_band
   WHERE instrument_id = :'award'

  UNION ALL
  SELECT 'rule_allowance', clauses, clause_text, operative_to,
         -- `informational`: a row that is never paid on its own line and only states a figure
         -- another row reads, such as the weekly maximum on a daily allowance (MA000119 cl 21.4(a)).
         -- Without it that row's per_week reads as the unit the allowance is PAID in, which two
         -- readers and a reviewer called a defect on 23 December 2026 after clearing it the day before.
         jsonb_build_object('trigger', trigger, 'unit', unit, 'all_purpose', all_purpose,
                            'informational', informational,
                            'other_columns', jsonb_strip_nulls(to_jsonb(rule_allowance) - ARRAY['id','instrument_id','clauses','clause_text','operative_from','operative_to','note','notes','created_at','updated_at','load_id','description','label','rule_key','key','source_note','clause_group_id']
                              - ARRAY['trigger','unit','all_purpose','informational']))
    FROM rule_allowance
   WHERE instrument_id = :'award'

  UNION ALL
  SELECT 'rule_roster', clauses, clause_text, operative_to,
         jsonb_build_object('kind', kind, 'value', value, 'value_secondary', value_secondary,
                             'window_days', window_days, 'overtime_consequence', overtime_consequence,
                             -- Who the rule is for (employment type, a named group of employees, a pay
                             -- stream) and anything else set on the row: a reviewer who cannot see that
                             -- a row is for club managers only calls it a rule for everyone.
                             'other_columns', jsonb_strip_nulls(to_jsonb(rule_roster) - ARRAY['id','instrument_id','clauses','clause_text','operative_from','operative_to','note','notes','created_at','updated_at','load_id','description','label','rule_key','key','source_note','clause_group_id']
                               - ARRAY['kind','value','value_secondary','window_days','overtime_consequence']))
    FROM rule_roster
   WHERE instrument_id = :'award'

  UNION ALL
  SELECT 'rule_leave', clauses, clause_text, operative_to,
         jsonb_build_object('source', source, 'paid', paid, 'applies_to', applies_to,
                             'worker_type', worker_type, 'accrual_method', accrual_method,
                             'weeks_per_year', weeks_per_year, 'days_per_occasion', days_per_occasion,
                             'hours_per_occasion', hours_per_occasion, 'excessive_weeks', excessive_weeks,
                             'cumulative', cumulative,
                             'other_columns', jsonb_strip_nulls(to_jsonb(rule_leave) - ARRAY['id','instrument_id','clauses','clause_text','operative_from','operative_to','note','notes','created_at','updated_at','load_id','description','label','rule_key','key','source_note','clause_group_id']
                               - ARRAY['source','paid','applies_to','worker_type','accrual_method','weeks_per_year','days_per_occasion','hours_per_occasion','excessive_weeks','cumulative']))
    FROM rule_leave
   WHERE instrument_id = :'award'

  UNION ALL
  SELECT 'rule_break_placement', clauses, clause_text, operative_to,
         -- pay_stream: who the placement rule is for where an award has separate streams. Read
         -- through to_jsonb so a database from before the column still answers (null).
         jsonb_build_object('kind', kind, 'value', value,
                            'pay_stream', to_jsonb(rule_break_placement)->'pay_stream',
                            -- break_kind: the kind of break the rule tests where the clause names one
                            -- (rest or meal); null where it tests every break.
                            'break_kind', to_jsonb(rule_break_placement)->'break_kind',
                            'other_columns', jsonb_strip_nulls(to_jsonb(rule_break_placement) - ARRAY['id','instrument_id','clauses','clause_text','operative_from','operative_to','note','notes','created_at','updated_at','load_id','description','label','rule_key','key','source_note','clause_group_id']
                              - ARRAY['kind','value','pay_stream','break_kind']))
    FROM rule_break_placement
   WHERE instrument_id = :'award'

  UNION ALL
  SELECT 'rule_break_entitlement', clauses, clause_text, operative_to,
         jsonb_build_object('hours_from', hours_from, 'hours_from_exclusive', hours_from_exclusive,
                             'hours_to', hours_to, 'paid_rest_breaks', paid_rest_breaks,
                             'rest_minutes', rest_minutes, 'unpaid_meal_breaks', unpaid_meal_breaks,
                             'meal_minutes_min', meal_minutes_min, 'meal_minutes_max', meal_minutes_max,
                             -- Who the band is for. Read through to_jsonb so a database from before these
                             -- columns existed still answers (null). Without them two bands starting at the
                             -- same hours for different employment types read as a contradiction.
                             'applies_to', to_jsonb(rule_break_entitlement)->'applies_to',
                             'pay_stream', to_jsonb(rule_break_entitlement)->'pay_stream',
                             'other_columns', jsonb_strip_nulls(to_jsonb(rule_break_entitlement) - ARRAY['id','instrument_id','clauses','clause_text','operative_from','operative_to','note','notes','created_at','updated_at','load_id','description','label','rule_key','key','source_note','clause_group_id']
                               - ARRAY['hours_from','hours_from_exclusive','hours_to','paid_rest_breaks','rest_minutes','unpaid_meal_breaks','meal_minutes_min','meal_minutes_max','applies_to','pay_stream']))
    FROM rule_break_entitlement
   WHERE instrument_id = :'award'
),
-- The tables: and clauses: filters, applied once so `rows` and `counted` are scoped the same way.
-- A filtered pull compared against an unfiltered count would fail the gate on its own filter.
scoped AS (
  SELECT * FROM base b
   WHERE (:'tables' = '' OR b.tbl = ANY (string_to_array(:'tables', ',')))
     AND (:'clauses' = '' OR EXISTS (
           SELECT 1 FROM unnest(string_to_array(:'clauses', ',')) AS p(prefix)
            WHERE b.clause LIKE p.prefix || '%'))
)
SELECT jsonb_build_object(
  'rows', coalesce((
    SELECT jsonb_agg(jsonb_build_object('tbl', tbl, 'clause', clause, 'clauseText', clause_text,
                                        'predicate', predicate)
                     ORDER BY tbl, clause, clause_text, predicate::text)
      FROM scoped WHERE clause_text IS NOT NULL AND operative_to IS NULL), '[]'::jsonb),
  'counted', (SELECT count(*) FROM scoped),
  'excluded', coalesce((
    SELECT jsonb_agg(jsonb_build_object(
             'tbl', tbl,
             'clause', coalesce(nullif(clause, ''), '(no clause cited)'),
             'reason', CASE WHEN clause_text IS NULL
                            THEN 'COUNTED BUT UNREADABLE: clause_text is null'
                            ELSE 'superseded: operative_to is set' END)
           ORDER BY (clause_text IS NULL) DESC, tbl, clause)
      FROM scoped WHERE clause_text IS NULL OR operative_to IS NOT NULL), '[]'::jsonb)
);
