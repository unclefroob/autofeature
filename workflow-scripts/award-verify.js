export const meta = {
  name: 'award-verify',
  description: 'Independent re-derivation + adversarial refutation of every predicate-bearing rule row against the award\'s own words',
  phases: [
    { title: 'Re-derive', detail: 'two blind readers per row, from clause_text alone' },
    { title: 'Diff',      detail: 'shipped vs both readers, field by field' },
    { title: 'Refute',    detail: 'a skeptic argues the shipped row is wrong, only on disagreement' },
  ],
}

// Method: awards/verify-workflow.md. Started by skills/award-verify/SKILL.md with
// args = { award, rows, choices?, service?, mode?, batches?, batchAbove?, skepticMax?, maxRows? },
// where rows is the array af-award-verify-rows wrote. af-award-run-file writes a copy of this script
// with the args inside it (`run.js`), which is how it is normally started.
//
// Some runs deliver `args` as the raw JSON text even when the caller passed an object. Parsing here
// is what kept a correct run from silently checking zero rows.
let A = args || {}
if (typeof A === 'string') {
  try { A = JSON.parse(A) } catch (e) { throw new Error('award-verify: args must be a JSON object with the fields listed above, not plain text.') }
}
const AWARD = A.award
const ALL_ROWS = A.rows || []
// The open questions of this award the customer answers in the app (the service's readings), as
// { clause, question, suggested, options }. Only the skeptic sees them: the readers stay blind.
const CHOICES = A.choices || []
// The service folder, so a skeptic can open the code before saying what it does.
const SVC = A.service || null

// Two ways to run, the same findings. 'each': two readers per distinct clause text and a skeptic per
// dispute. 'batched': the clause texts split across `batches` files, two blind readers per file, then
// ONE skeptic rules on every disagreement with the code open. On MA000009 (149 rows, 73 clause
// texts) 'each' meant about 150 agents; 8 readers and one skeptic found the same faults.
// 'auto' batches above `batchAbove` clause texts.
const MODE = A.mode || 'auto'
const BATCH_ABOVE = A.batchAbove || 40
const BATCHES = Math.max(1, A.batches || 4)
const SKEPTIC_MAX = A.skepticMax || 80   // disputes one skeptic is given; more get a second skeptic

// A safety limit, not a sample: a normal award has a few hundred predicate rows, so every row is
// checked. Anything the limit cuts is logged and returned, and the report lists it first.
const MAX_ROWS = A.maxRows || 3000
const ROWS = ALL_ROWS.slice(0, MAX_ROWS)
const cutByLimit = ALL_ROWS.slice(MAX_ROWS).map((r, i) => `${r.tbl}:${r.clause}#${MAX_ROWS + i}`)
if (cutByLimit.length) log(`CUT BY THE LIMIT: ${cutByLimit.length} of ${ALL_ROWS.length} rows were not checked (maxRows ${MAX_ROWS}).`)

// ---- begin vocabulary (bin/af-award-verify-batch reads from here to "end vocabulary") ----
// ---------- per-table field vocabulary ----------
// The truth is db/schema.sql in rosterio-compliance-service (its CHECK lists and column types);
// this has to move when that does. A reader is only useful if it picks from the SAME vocabulary the
// database uses. Days are 0=Sunday..6=Saturday throughout, matching rule_span.day_of_week and
// rule_condition.days_of_week.
const ROSTER_KINDS = [
  'min_engagement','max_daily_hours','meal_break_after','rest_between_shifts',
  'max_consecutive_days','max_days_per_week','consecutive_days_off','max_days_per_cycle',
  'ordinary_hours_continuous','transport_reimbursement','part_time_ordinary_ceiling',
  'sunday_days_off','shiftwork_public_holiday_avoidance','roster_change_notice',
  'no_mixed_shiftwork','roster_period_max','shift_hours_continuous','recall_minimum',
  'outside_agreed_pattern','excess_travel_costs','travelling_time','moving_expenses',
  // Added with MA000003. A reader whose vocabulary cannot express the shipped
  // value will always disagree with it, so this list going stale manufactures
  // false findings, the opposite failure to the one this workflow exists for.
  'sunday_overtime_minimum','cycle_ordinary_hours',
  // Added 22 December 2026, when a run on MA000119 was about to hand readers a list of 24 kinds
  // for an award using 16 others: every one of those rows would have come back as a disagreement.
  // The engine had 46 kinds by then (src/engine/roster/types.ts, RosterRuleKind). This list is a
  // copy and af-award-verify-rows now refuses to start when a pulled row uses a value it lacks.
  'break_times_in_roster','days_off_per_week','long_day_rest','max_long_days_per_cycle',
  'max_split_spread','meal_break_agreed_limit','meal_break_late_payment','min_daily_hours',
  'min_full_days_off_per_cycle','nes_weekly_hours','no_overtime','one_off_roster_change',
  'paid_meal_break_if_meal_late','part_time_weekly_minimum','pattern_change_notice',
  'public_holiday_minimum','rdo_minimum','rdo_notice','rest_after_overtime',
  'roster_change_avoidance',
  // 23 December 2026: the Restaurant award's definition of a rostered day off (cl 2).
  'rdo_continuous_hours','short_day_agreement','special_clothing_reimbursement',
  // 23 December 2026: Fast Food cl 10.5 and 10.7.
  'pattern_change_record',
  // 24 December 2026: Hospitality cl 16.3, 18.3 and 15.3.
  'elective_meal_break','no_shiftwork','remote_catering_cycle_hours',
  'max_shift_parts','sleepover_adjacent_work',
  'sunday_minimum',
  'saturday_overtime_minimum',
  'consecutive_days_off_occasions',
  'sunday_off_per_cycle','roster_notice_in_advance',
  'weekend_off_per_cycle','shiftworker_shifts_per_day','public_holiday_overtime_minimum',
  // 28 December 2026: SCHADS (MA000100) cl 25.7(e) and 25.7(f).
  'sleepover_work_minimum','sleepover_adjacent_minimum','recall_meal_break',
]

// What each later kind's `value` holds. The first 24 kinds are named after what they measure; these
// are not, and a reader who cannot tell hours from days disagrees with a correct row.
const ROSTER_KIND_NOTES = {
  pattern_change_notice: "notice of an employer's change to a part-timer's agreed pattern of hours; value = days of notice, value_secondary = hours of notice in an emergency",
  one_off_roster_change: "a one-off roster change; value is a 0 placeholder",
  special_clothing_reimbursement: "reimbursing the cost of clothing the employer requires; value is a 0 placeholder",
  paid_meal_break_if_meal_late: "a paid meal break owed when the unpaid meal break is rostered late; value = the hours into the shift after which it is owed, value_secondary = its length in minutes",
  meal_break_late_payment: "extra pay while a meal break has not been given; value = hours after starting work from which it runs, value_secondary = the percentage of the ordinary hourly rate paid extra",
  meal_break_agreed_limit: "the later limit for a meal break under an agreement between employer and employee; value = hours",
  break_times_in_roster: "the roster must show break times; value is a 0 placeholder",
  public_holiday_minimum: "the fewest hours paid for work on a public holiday; value = hours (one row per employment type where the figures differ)",
  rdo_minimum: "the fewest hours paid for work on a rostered day off; value = hours",
  short_day_agreement: "a full-timer's day shorter than value hours needs an agreement",
  rdo_notice: "notice of a rostered day off; value = days",
  rest_after_overtime: "the break after overtime before the next start; value = hours",
  no_overtime: "a class of employee must not be required to work overtime; value is 0",
  long_day_rest: "a break required after a run of long days; value = the break in hours, value_secondary = the number of long days in a row that must be exceeded",
  max_long_days_per_cycle: "the most long days in a roster cycle; value = the most days, value_secondary = the hours a day must exceed to count as long",
  min_full_days_off_per_cycle: "the fewest full days off in a roster cycle; value = days",
  max_split_spread: "the longest spread of a split (broken) shift from first start to last finish; value = hours",
  part_time_weekly_minimum: "the fewest hours a week a part-timer is engaged for; value = hours",
  min_daily_hours: "the fewest hours rostered on a day; value = hours (one row per employment type)",
  days_off_per_week: "days off each week; value = days",
  nes_weekly_hours: "the weekly hours past which additional hours must be reasonable; value = hours",
  roster_change_avoidance: "a shift moved to avoid a payment is paid as if the roster had not changed; value is a 0 placeholder",
  pattern_change_record: "a change to a part-timer's agreed pattern must be recorded in writing in time; value is a 0 placeholder",
  rdo_continuous_hours: "the continuous period a rostered day off must be, from the end of the last shift before it to the start of the next; value = hours",
  elective_meal_break: "a meal break the employee may elect by a written request; value = the shift hours past which it may be asked for, value_secondary = the shift hours up to which",
  no_shiftwork: "a class of employee must not be required to work shiftwork; value is 0",
  remote_catering_cycle_hours: "the most ordinary hours in one week of a remote catering cycle, or its average; value = hours",
  max_shift_parts: "a day's work broken into parts (a broken or split shift); value = the most parts a day may be broken into, value_secondary = the fewest hours the parts must add up to without meal breaks",
  sleepover_adjacent_work: "work immediately before and after a sleepover; value = the most hours of work either side of it, value_secondary = the continuous hours a sleepover must be",
  sunday_minimum: "a minimum payment for work on a Sunday; value = the fewest hours paid",
  saturday_overtime_minimum: "a minimum payment for overtime worked on a Saturday; value = the fewest hours paid",
  consecutive_days_off_occasions: "a run of consecutive days off that must happen a number of times in a period; value = the days in each run, value_secondary = how many occasions, window_days = the period in days",
  sunday_off_per_cycle: "Sundays that must be free of ordinary hours in a period; value = how many Sundays off, window_days = the period in days",
  roster_notice_in_advance: "how far ahead a written roster must be given; value = the days in advance",
  weekend_off_per_cycle: "consecutive days off including a Saturday and Sunday that must be given in a period; value = the consecutive days off, window_days = the period in days",
  shiftworker_shifts_per_day: "the most shifts a shiftworker may be required to work in 24 hours; value = the number of shifts, window_days = 1",
  public_holiday_overtime_minimum: "a minimum payment for overtime worked on a public holiday; value = the fewest hours paid",
  sleepover_work_minimum: "a minimum payment each time an employee is required to work during a sleepover; value = the fewest hours paid",
  sleepover_adjacent_minimum: "work rostered immediately before or after a sleepover must be rostered or paid for a minimum on at least one side; value = the fewest hours",
  recall_meal_break: "a paid meal break owed to an employee recalled to work overtime; value = the hours of recall work past which one is owed (and after each further run of that many hours), value_secondary = its length in minutes",
}

// rule_break_placement.kind, from the CHECK in db/schema.sql. MA000119 cl 16 added the last six.
const BREAK_PLACEMENT_KINDS = [
  'no_break_in_first_hour','no_break_in_last_hour','no_combined_breaks','max_hours_before_meal',
  'rest_breaks_split','unpaid_meal_break_not_before','meal_break_within_first_hours',
  'paid_meal_break_not_before','paid_meal_break_within','rest_break_after_meal_run',
  'rest_break_after_overtime','rest_break_in_longer_period','rest_break_in_first_half',
  'rest_break_in_day_overtime','no_rest_break_after_meal_resume',
]

// rule_allowance.unit, from rule_allowance_unit_check_v2. per_day came with MA000119 cl 21.4(a).
const ALLOWANCE_UNITS = ['per_hour', 'per_shift', 'per_day', 'per_week', 'per_occasion', 'per_km']

const SCHEMAS = {
  rule_condition: {
    fields: 'hour_type (ordinary|overtime), days_of_week (array of 0-6, 0=Sunday, null=any), ' +
      'time_from/time_to (local wall-clock, null=all day), public_holiday (true|false|null=either), ' +
      'ot_hours_from/ot_hours_to (hours INTO that day\'s overtime, not into the shift), ' +
      'priority (integer, highest wins), worker_type (standard|shiftworker|null=either), ' +
      'whole_shift (true = evaluate at shift START and apply to every hour), ' +
      'qualifying_window (true = the clause DEFINES which shifts a set of rates applies to by when the shift ' +
      'starts, e.g. "shiftwork means a shift starting at or after 6.00 pm"; such a row carries no rate, ' +
      'its times are the window the START must fall in, and whole_shift is false on it. false for every ' +
      'row that states a rate)',
    schema: {
      type: 'object', required: ['hourType', 'reasoning'],
      properties: {
        hourType: { type: 'string', enum: ['ordinary', 'overtime'] },
        daysOfWeek: { type: ['array', 'null'], items: { type: 'integer', minimum: 0, maximum: 6 } },
        timeFrom: { type: ['string', 'null'] },
        timeTo: { type: ['string', 'null'] },
        publicHoliday: { type: ['boolean', 'null'] },
        otHoursFrom: { type: ['number', 'null'] },
        otHoursTo: { type: ['number', 'null'] },
        priority: { type: ['integer', 'null'] },
        workerType: { type: ['string', 'null'], enum: ['standard', 'shiftworker', null] },
        wholeShift: { type: 'boolean' },
        qualifyingWindow: { type: 'boolean' },
        reasoning: { type: 'string' },
      },
    },
  },
  rule_span: {
    fields: 'day_of_week (0-6, 0=Sunday), worker_type (standard|shiftworker|null=either), ' +
      'time_from/time_to (the ordinary-hours window that day; a day with no row has NO ordinary hours)',
    schema: {
      type: 'object', required: ['dayOfWeek', 'timeFrom', 'timeTo', 'reasoning'],
      properties: {
        dayOfWeek: { type: 'integer', minimum: 0, maximum: 6 },
        workerType: { type: ['string', 'null'] },
        timeFrom: { type: 'string' },
        timeTo: { type: 'string' },
        reasoning: { type: 'string' },
      },
    },
  },
  rule_overtime_threshold: {
    fields: 'employment_type (full_time|part_time|casual), daily_hours, long_day_hours ' +
      '(the higher figure on ONE nominated day/week — only where the award grants this AND it needs ' +
      'a roster to apply, in which case it should be null, not guessed), weekly_hours',
    schema: {
      type: 'object', required: ['employmentType', 'dailyHours', 'weeklyHours', 'reasoning'],
      properties: {
        employmentType: { type: 'string', enum: ['full_time', 'part_time', 'casual'] },
        dailyHours: { type: 'number' },
        longDayHours: { type: ['number', 'null'] },
        weeklyHours: { type: 'number' },
        reasoning: { type: 'string' },
      },
    },
  },
  rule_junior_band: {
    fields: 'classification (verbatim published name), age_from/age_to (inclusive, null=unbounded), ' +
      'service_months_from/service_months_to (null unless the band turns on length of service too)',
    schema: {
      type: 'object', required: ['ageFrom', 'ageTo', 'reasoning'],
      properties: {
        ageFrom: { type: ['integer', 'null'] },
        ageTo: { type: ['integer', 'null'] },
        serviceMonthsFrom: { type: ['integer', 'null'] },
        serviceMonthsTo: { type: ['integer', 'null'] },
        reasoning: { type: 'string' },
      },
    },
  },
  rule_allowance: {
    fields: 'trigger (employee_attribute|location_attribute|shift_event|claim), ' +
      `unit (${ALLOWANCE_UNITS.join('|')}), ` +
      'all_purpose (true only if the allowance is added to the BASE before penalties, not listed beside them), ' +
      'informational (true = this row is never paid on its own line: it states a figure another row reads, ' +
      'such as the weekly MAXIMUM on an allowance paid per day; a clause like "$X per day up to a maximum of $Y ' +
      'per week" is TWO rows, a per_day row that is paid and a per_week informational row holding the maximum. ' +
      'false for every row that is paid)',
    schema: {
      type: 'object', required: ['trigger', 'unit', 'allPurpose', 'reasoning'],
      properties: {
        trigger: { type: 'string', enum: ['employee_attribute', 'location_attribute', 'shift_event', 'claim'] },
        unit: { type: 'string', enum: ALLOWANCE_UNITS },
        allPurpose: { type: 'boolean' },
        informational: { type: 'boolean' },
        reasoning: { type: 'string' },
      },
    },
  },
  rule_roster: {
    fields: `kind (CLOSED vocabulary, pick exactly one: ${ROSTER_KINDS.join(', ')}). ` +
      `What the less obvious kinds hold: ${Object.entries(ROSTER_KIND_NOTES).map(([k, v]) => `${k} = ${v}`).join('; ')}. Then: ` +
      'value/value_secondary (the threshold the clause states), window_days (surrounding roster needed), ' +
      'overtime_consequence (none|whole_day — whole_day ONLY if the clause can name the breaching day)',
    schema: {
      type: 'object', required: ['kind', 'value', 'windowDays', 'overtimeConsequence', 'reasoning'],
      properties: {
        kind: { type: 'string', enum: ROSTER_KINDS },
        value: { type: 'number' },
        valueSecondary: { type: ['number', 'null'] },
        windowDays: { type: 'integer' },
        overtimeConsequence: { type: 'string', enum: ['none', 'whole_day'] },
        reasoning: { type: 'string' },
      },
    },
  },
  rule_leave: {
    fields: 'source (nes|award — "the Act says" and "the award says" are different claims), ' +
      'paid (boolean), applies_to (array of full_time|part_time|casual), worker_type (null=any), ' +
      'accrual_method (progressive|upfront_annual|per_occasion), weeks_per_year (progressive/upfront only), ' +
      'days_per_occasion vs hours_per_occasion — THESE ARE NOT INTERCHANGEABLE. A period stated as ' +
      '"hours of absence" (elapsed time, e.g. cl 29.3\'s 48 hours) is hours_per_occasion; a period stated ' +
      'in DAYS is days_per_occasion. Converting one into the other by multiplying by rostered hours is ' +
      'exactly the defect that shipped once already. At most one of the two may be set. ' +
      'excessive_weeks (the balance, in weeks, at which cl 28.5-style excessive-leave provisions bite; ' +
      'null if the award has none), cumulative (does an unused balance carry over)',
    schema: {
      type: 'object', required: ['source', 'paid', 'accrualMethod', 'reasoning'],
      properties: {
        source: { type: 'string', enum: ['nes', 'award'] },
        paid: { type: 'boolean' },
        appliesTo: { type: 'array', items: { type: 'string', enum: ['full_time', 'part_time', 'casual'] } },
        workerType: { type: ['string', 'null'] },
        accrualMethod: { type: 'string', enum: ['progressive', 'upfront_annual', 'per_occasion'] },
        weeksPerYear: { type: ['number', 'null'] },
        daysPerOccasion: { type: ['number', 'null'] },
        hoursPerOccasion: { type: ['number', 'null'] },
        excessiveWeeks: { type: ['number', 'null'] },
        cumulative: { type: 'boolean' },
        reasoning: { type: 'string' },
      },
    },
  },
  rule_break_placement: {
    fields: `kind (CLOSED vocabulary: ${BREAK_PLACEMENT_KINDS.join(', ')}; the last six are all HOURS: ` +
      'unpaid_meal_break_not_before = the unpaid meal break may not start in the first N hours, ' +
      'meal_break_within_first_hours = the unpaid meal break is taken within the first N hours, ' +
      'paid_meal_break_not_before = a paid meal break may not start before N hours, ' +
      'paid_meal_break_within = a paid meal break is taken within the first N hours, ' +
      'rest_break_after_meal_run = a stretch of more than N hours after the meal break earns a rest break, ' +
      'rest_break_after_overtime = more than N hours of overtime past the rostered finish earns a rest break, ' +
      'rest_break_in_longer_period = a single rest break must fall in the longer of the two work periods either side of the meal break; no meaningful value, ' +
      'rest_break_in_first_half = the rest break must be taken in the first half of the day or shift; no meaningful value, ' +
      'rest_break_in_day_overtime = more than N hours of overtime on named days, in a shift starting before a stated time, earns a paid rest break; value = the hours, ' +
      'no_rest_break_after_meal_resume = a rest break may not be taken within N minutes or hours of resuming work after the meal break; read which the clause states), ' +
      'value (hours or minutes — read which the clause states; ' +
      'no_break_in_first_hour/last_hour and max_hours_before_meal are HOURS, no_combined_breaks is MINUTES ' +
      'of contiguity, rest_breaks_split has no meaningful value beyond a placeholder), ' +
      'pay_stream (the named group of employees the rule is for where the award has separate streams, ' +
      'such as exhibition employees; null where it is for every stream), ' +
      'break_kind (rest or meal where the clause limits the rule to that kind of break; null where it covers every break)',
    schema: {
      type: 'object', required: ['kind', 'value', 'reasoning'],
      properties: {
        kind: { type: 'string', enum: BREAK_PLACEMENT_KINDS },
        value: { type: 'number' },
        payStream: { type: ['string', 'null'] },
        breakKind: { type: ['string', 'null'] },
        reasoning: { type: 'string' },
      },
    },
  },
  // Added after a run reported "0 skipped for lack of a schema" while checking none of this
  // table. A table absent from BOTH this map and awards/verify-rows.sql is not skipped, it is
  // invisible, and the run's own coverage line says nothing about it. The rows are a
  // break-length band table, exactly the shared-clause_text shape the grouping handles.
  rule_break_entitlement: {
    fields: 'hours_from / hours_to (the band of SHIFT LENGTH in hours this row covers; hours_to null ' +
      'means unbounded above), hours_from_exclusive (true where the band starts STRICTLY above ' +
      'hours_from — read the boundary wording: "4 hours or more but no more than 5" means 5 hours ' +
      'earns THIS band, so the next one must start above 5), paid_rest_breaks (how many), ' +
      'rest_minutes (each, not the total), unpaid_meal_breaks (how many), ' +
      'meal_minutes_min / meal_minutes_max (the range the clause permits, null where it states none). ' +
      'applies_to (array of full_time|part_time|casual the band is for, null where the clause gives it to ' +
      'everyone), pay_stream (the named group of employees the band is for where the award has separate ' +
      'streams, such as exhibition employees, null where it is for every stream). ' +
      'Enumerate one instance per band the clause states, including any band that earns NOTHING — ' +
      'a short shift with no entitlement is a row, not an absence.',
    schema: {
      type: 'object', required: ['hoursFrom', 'paidRestBreaks', 'restMinutes', 'unpaidMealBreaks', 'reasoning'],
      properties: {
        hoursFrom: { type: 'number' },
        hoursFromExclusive: { type: 'boolean' },
        hoursTo: { type: ['number', 'null'] },
        paidRestBreaks: { type: 'integer' },
        restMinutes: { type: 'integer' },
        unpaidMealBreaks: { type: 'integer' },
        mealMinutesMin: { type: ['integer', 'null'] },
        mealMinutesMax: { type: ['integer', 'null'] },
        appliesTo: { type: ['array', 'null'], items: { type: 'string' } },
        payStream: { type: ['string', 'null'] },
        reasoning: { type: 'string' },
      },
    },
  },
}
// ---- end vocabulary ----

// ---------- Grouping: rows that share one clause_text share one legal sentence ----------
// A table-shaped clause (cl 15.1's span, cl 15.4's overtime thresholds) describes SEVERAL rows in
// one passage: rule_span has 7 rows citing identical text for cl 15.1, one per day. Asking a blind
// reader for "the fields for THIS row" without saying which is unanswerable, and telling it which
// would leak the fact being verified. So the reader enumerates EVERY row the text describes, and
// each shipped row is matched to whichever derived entry agrees with it best. A shipped row nothing
// resembles is real evidence on its own.
const groupKey = (row) => `${row.tbl}::${row.clauseText}`

function buildGroups(rows) {
  const groups = new Map()
  for (const row of rows) {
    const k = groupKey(row)
    if (!groups.has(k)) groups.set(k, { tbl: row.tbl, clause: row.clause, clauseText: row.clauseText, rows: [] })
    groups.get(k).rows.push(row)
  }
  return [...groups.values()]
}

// ---------- Stage 1 (per GROUP): two blind readers, in parallel ----------
function readerPromptSingle(group, spec) {
  return `You are reading ONE clause of the ${AWARD} modern award, cited as "${group.clause}". You have ` +
    `not seen how anyone else modelled it — derive the structured fields from the words alone.\n\n` +
    `CLAUSE TEXT (verbatim, the award's own words):\n"""\n${group.clauseText}\n"""\n\n` +
    `Fields to derive: ${spec.fields}\n\n` +
    `If the clause text alone cannot settle a field, say so honestly in "reasoning" and give your best ` +
    `reading rather than a guess dressed as certainty. Days of week: 0=Sunday..6=Saturday, matching the ` +
    `Fair Work convention. Times as 24-hour "HH:MM" (e.g. "21:00", never "9.00 pm" or "21:00:00"). Do ` +
    `not infer anything the text does not say.`
}

function readerPromptGroup(group, spec) {
  return `You are reading ONE clause of the ${AWARD} modern award, cited as "${group.clause}". This ` +
    `clause describes MORE THAN ONE structured rule in a single passage — a table, a list of ` +
    `employment types, a list of days, several named things of the same kind. Nobody is telling you ` +
    `how many there are or which one to focus on. Enumerate EVERY distinct instance the text supports, ` +
    `as an array — no more than the text justifies, no fewer. You have not seen how anyone else ` +
    `modelled this.\n\n` +
    `CLAUSE TEXT (verbatim, the award's own words):\n"""\n${group.clauseText}\n"""\n\n` +
    `Fields to derive PER INSTANCE: ${spec.fields}\n\n` +
    `If nothing in the text distinguishes between instances along some dimension — a general rule ` +
    `stated once rather than spelled out per day or per type — that means the SAME values repeat across ` +
    `every instance of that dimension. Describe every instance the record needs (all seven days if the ` +
    `dimension is day of week, all three employment types if it is that), not fewer just because the ` +
    `text was written generally rather than as a table.\n\n` +
    `Days of week: 0=Sunday..6=Saturday. Times as 24-hour "HH:MM" (e.g. "21:00", never "9.00 pm" or ` +
    `"21:00:00"). Do not infer anything the text does not say.`
}

async function deriveGroup(group) {
  const spec = SCHEMAS[group.tbl]
  if (!spec) return { group, skipped: true, reason: `no schema for ${group.tbl} yet` }
  const many = group.rows.length > 1
  const schema = many
    ? { type: 'object', required: ['items'],
        properties: { items: { type: 'array', items: spec.schema }, reasoning: { type: 'string' } } }
    : spec.schema
  const prompt = many ? readerPromptGroup(group, spec) : readerPromptSingle(group, spec)
  const [a, b] = await parallel([
    () => agent(prompt, { label: `read:${group.tbl}:${group.clause}:A`, phase: 'Re-derive', schema, model: 'sonnet' }),
    () => agent(prompt, { label: `read:${group.tbl}:${group.clause}:B`, phase: 'Re-derive', schema, model: 'sonnet' }),
  ])
  // A reader that died is not evidence of anything and must not be diffed against.
  if (!a || !b) return { group, skipped: true, reason: 'a reader failed or was skipped' }
  return { group, arrA: many ? a.items : [a], arrB: many ? b.items : [b] }
}

// ---------- Stage 2 (per ROW, looked up by group): match, then diff, three-way ----------
// ---- begin diff (bin/af-award-verify-batch reads from here to "end diff") ----
// Postgres serialises `time` as "07:00:00"; a model writes "07:00", "7:00 am", "7am". Plain string
// equality would flag every time field on every row for a formatting difference. Parse anything
// recognisable to minutes since midnight; fall back to string equality for what does not parse.
const TIME_RE = /^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(am|pm)?$/i
function toMinutes(v) {
  if (typeof v !== 'string') return null
  const m = v.trim().match(TIME_RE)
  if (!m) return null
  let h = parseInt(m[1], 10)
  const min = m[2] ? parseInt(m[2], 10) : 0
  const suffix = m[3] ? m[3].toLowerCase() : null
  if (suffix === 'pm' && h < 12) h += 12
  if (suffix === 'am' && h === 12) h = 0
  // 24:00 is Postgres's own end-of-day boundary (a shift running to local midnight), distinct from
  // 00:00. A correct shiftworker span ("24:00:00" shipped, "24:00" derived) once failed on this.
  if (h === 24 && min === 0) return 24 * 60
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

// Field-scoped deliberately: only columns known to hold a clock time are parsed as one. A
// purely numeric enum value elsewhere must never be reinterpreted as a time.
const TIME_FIELDS = new Set(['time_from', 'time_to'])
function normalize(v, field) {
  if (Array.isArray(v)) return JSON.stringify([...v].sort())
  if (v === undefined) return null
  if (TIME_FIELDS.has(field) && typeof v === 'string') {
    const mins = toMinutes(v)
    if (mins !== null) return `t:${mins}`
  }
  return v
}

const FIELD_MAP = {
  rule_condition: [['hourType', 'hour_type'], ['daysOfWeek', 'days_of_week'], ['timeFrom', 'time_from'],
    ['timeTo', 'time_to'], ['publicHoliday', 'public_holiday'], ['otHoursFrom', 'ot_hours_from'],
    ['otHoursTo', 'ot_hours_to'], ['priority', 'priority'], ['workerType', 'worker_type'], ['wholeShift', 'whole_shift'],
    ['qualifyingWindow', 'qualifying_window']],
  rule_span: [['dayOfWeek', 'day_of_week'], ['workerType', 'worker_type'], ['timeFrom', 'time_from'], ['timeTo', 'time_to']],
  rule_overtime_threshold: [['employmentType', 'employment_type'], ['dailyHours', 'daily_hours'],
    ['longDayHours', 'long_day_hours'], ['weeklyHours', 'weekly_hours']],
  rule_junior_band: [['ageFrom', 'age_from'], ['ageTo', 'age_to'],
    ['serviceMonthsFrom', 'service_months_from'], ['serviceMonthsTo', 'service_months_to']],
  rule_allowance: [['trigger', 'trigger'], ['unit', 'unit'], ['allPurpose', 'all_purpose'],
    ['informational', 'informational']],
  rule_roster: [['kind', 'kind'], ['value', 'value'], ['valueSecondary', 'value_secondary'],
    ['windowDays', 'window_days'], ['overtimeConsequence', 'overtime_consequence']],
  rule_leave: [['source', 'source'], ['paid', 'paid'], ['appliesTo', 'applies_to'],
    ['workerType', 'worker_type'], ['accrualMethod', 'accrual_method'], ['weeksPerYear', 'weeks_per_year'],
    ['daysPerOccasion', 'days_per_occasion'], ['hoursPerOccasion', 'hours_per_occasion'],
    ['excessiveWeeks', 'excessive_weeks'], ['cumulative', 'cumulative']],
  rule_break_placement: [['kind', 'kind'], ['value', 'value'], ['payStream', 'pay_stream'], ['breakKind', 'break_kind']],
  rule_break_entitlement: [['hoursFrom', 'hours_from'], ['hoursFromExclusive', 'hours_from_exclusive'],
    ['hoursTo', 'hours_to'], ['paidRestBreaks', 'paid_rest_breaks'], ['restMinutes', 'rest_minutes'],
    ['unpaidMealBreaks', 'unpaid_meal_breaks'], ['mealMinutesMin', 'meal_minutes_min'],
    ['mealMinutesMax', 'meal_minutes_max'], ['appliesTo', 'applies_to'], ['payStream', 'pay_stream']],
}

// How many of a candidate's fields disagree with the shipped row. Matching on field agreement
// rather than on a given identity is what keeps this blind: the candidate that looks most like the
// shipped row wins, and if NOTHING looks like it, that is itself the finding.
function mismatchCount(tbl, shippedPredicate, candidate) {
  return FIELD_MAP[tbl].filter(([readerKey, dbKey]) =>
    normalize(shippedPredicate[dbKey], dbKey) !== normalize(candidate[readerKey], dbKey)
  ).length
}

function bestMatch(tbl, shippedPredicate, candidates) {
  if (!candidates || candidates.length === 0) return null
  return candidates.reduce((best, c) =>
    mismatchCount(tbl, shippedPredicate, c) < mismatchCount(tbl, shippedPredicate, best) ? c : best
  )
}

function diffField(field, shipped, a, b) {
  const s = normalize(shipped, field), av = normalize(a, field), bv = normalize(b, field)
  if (s === av && s === bv) return null
  return { field, shipped, readerA: a, readerB: b }
}

// Fields that are the engine's own wiring, not the award's words: how many days of roster a rule
// needs to see, which of two rows wins where both match, which input a payment hangs off. A reader
// cannot get them from a clause, so they disagree on most rows. On MA000009, 61 of the disputes were
// these, and they hid the one that changed pay. They are listed apart and not sent to a skeptic.
// What they decide is still checked elsewhere: which rate wins by the golden tests and the scenarios
// (Step 7), the trigger by the screens that send it (Step 7.7). Hours, days, limits, percentages,
// times and kinds are legal fields and always go to the skeptic.
const INTERNAL_FIELDS = {
  rule_roster: ['window_days'],
  rule_condition: ['priority'],
  rule_allowance: ['trigger'],
}
const isInternal = (tbl, field) => (INTERNAL_FIELDS[tbl] || []).includes(field)
// ---- end diff ----

function diffRow(row, groupResultsByKey) {
  const groupResult = groupResultsByKey.get(groupKey(row))
  if (!groupResult || groupResult.skipped) return { row, skipped: true, reason: groupResult ? groupResult.reason : 'no group result' }

  const matchedA = bestMatch(row.tbl, row.predicate, groupResult.arrA)
  const matchedB = bestMatch(row.tbl, row.predicate, groupResult.arrB)
  if (!matchedA || !matchedB) {
    return { row, flagged: true,
      diffs: [{ field: '*', shipped: row.predicate, readerA: matchedA, readerB: matchedB,
        note: 'a reader returned nothing resembling this row at all' }] }
  }

  const all = FIELD_MAP[row.tbl]
    .map(([readerKey, dbKey]) => diffField(dbKey, row.predicate[dbKey], matchedA[readerKey], matchedB[readerKey]))
    .filter(Boolean)
  const diffs = all.filter((d) => !isInternal(row.tbl, d.field))
  const internal = all.filter((d) => isInternal(row.tbl, d.field))
  return { row, a: matchedA, b: matchedB, diffs, internal, flagged: diffs.length > 0, internalOnly: !diffs.length && internal.length > 0 }
}

// ---------- Stage 3: adversarial skeptic, ONLY on flagged rows ----------
// A verdict that claims behaviour ("this overpays", "this never fires") must quote the file and line
// it read: a skeptic arguing well reaches for consequences, and one returned a confident, invented
// mechanism against a correct row. That is also why `high` blocks rather than auto-fixes.
//
// One skeptic per DISPUTE, not per row. Rows of one clause that differ only in a field nobody
// disputed (seven whole-day spans, one per day of the week) raise the same question seven times, and
// one run sent seven skeptics to write the same paragraph. Rows share a skeptic only when the table,
// the clause text and every disputed field's three values are identical, and the skeptic is shown
// every row it is answering for.
function disputeKey(d) { return JSON.stringify([d.row.tbl, d.row.clauseText, d.diffs]) }

// "20.7(b), 20.7(c)" names clause 20.7. A choice belongs to a row when they name a clause in common.
const leafClauses = (cited) => String(cited || '').replace(/\([^)]*\)/g, ' ').match(/\b(?:\d+[A-Z]?|[A-Z])(?:\.\d+)*\b/g) || []
function choicesFor(row) {
  const mine = new Set(leafClauses(row.clause))
  return CHOICES.filter((c) => leafClauses(c.clause).some((x) => mine.has(x)))
}

async function refute(bundle) {
  const { rows, diffs } = bundle
  const row = rows[0]
  const shipped = rows.length === 1
    ? `SHIPPED predicate: ${JSON.stringify(row.predicate)}\n\n`
    : `SHIPPED predicates (${rows.length} rows that raise the same dispute; they differ only in fields ` +
      `the readers agreed with, and your verdict is recorded against every one of them, so say so if it ` +
      `does not hold for all):\n${rows.map((r) => JSON.stringify(r.predicate)).join('\n')}\n\n`
  const prompt = `You are checking one rule against the ${AWARD} award. Two independent readers, given ` +
    `only the clause text, derived at least one field differently from what was shipped. Your job is to ` +
    `argue the SHIPPED row is wrong — find the real defect if there is one. Only report no defect if you ` +
    `genuinely cannot construct the case; a benign difference in how the same fact is represented is not ` +
    `a defect, but a wrong day, a wrong boundary, a wrong number of hours or a wrong percentage is.\n\n` +
    `CLAUSE "${row.clause}" TEXT:\n"""\n${row.clauseText}\n"""\n\n` +
    shipped +
    `FIELDS WHERE THE INDEPENDENT READERS DISAGREED WITH IT:\n${JSON.stringify(diffs, null, 2)}\n\n` +
    (choicesFor(row).length
      ? `QUESTIONS THIS CLAUSE LEAVES OPEN, which each customer answers for themselves in the app, with ` +
        `the answer the shipped rows start from:\n${JSON.stringify(choicesFor(row), null, 2)}\n` +
        `If the disagreement is exactly one of these questions, and the shipped row holds the starting ` +
        `answer, the row is a recorded choice and not a defect: say which question. If the clause's own ` +
        `words rule the starting answer out, that IS a defect, and say that.\n\n`
      : '') +
    `Decide field by field. Cite the exact words of the clause that settle each one.`
  return agent(prompt, {
    label: `refute:${row.tbl}:${row.clause}`, phase: 'Refute', model: 'opus',
    schema: {
      type: 'object', required: ['isDefect', 'confidence', 'explanation'],
      properties: {
        isDefect: { type: 'boolean' },
        confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
        explanation: { type: 'string' },
        correctedFields: { type: 'object' },
      },
    },
  })
}

// ---------- Batched mode: a file of clause texts per pair of readers, one skeptic for them all ----------
// The readers are as blind as in 'each' mode: each is given clause texts and the field guide, never
// the shipped rows. Their answers come back keyed by the clause text's number, so the match and diff
// below are the ones 'each' mode uses.
function batchReaderPrompt(part) {
  const tables = [...new Set(part.map((g) => g.tbl))]
  const guide = tables.map((t) => `${t}: answer keys ${Object.keys(SCHEMAS[t].schema.properties).join(', ')}. ` +
    `Fields: ${SCHEMAS[t].fields}`).join('\n\n')
  return `You are reading ${part.length} clause texts of the ${AWARD} modern award. For each one, derive ` +
    `the structured fields from the words alone. You have not seen how anyone else modelled them.\n\n` +
    `FIELD GUIDE, per table:\n${guide}\n\n` +
    `For every numbered text below, return { g: <its number>, items: [...] }. items is an array: one ` +
    `instance where the text describes one rule; where it describes more than one (a table, a list of ` +
    `employment types or days, several things of one kind), every instance the text supports, no more ` +
    `and no fewer. A rule stated once for every day or every employment type is one instance per day or ` +
    `type. Each instance uses exactly the answer keys listed for its table, with a short reasoning.\n\n` +
    `If the text alone cannot settle a field, say so in reasoning and give your best reading. Days of ` +
    `week: 0=Sunday..6=Saturday. Times as 24-hour "HH:MM". Do not infer anything the text does not say. ` +
    `Answer every number; one left out is a clause nobody checked.\n\n` +
    part.map((g) => `[${g.g}] table ${g.tbl}, cited as "${g.clause}"` +
      `${g.rows.length > 1 ? ', describes more than one rule' : ''}\n"""\n${g.clauseText}\n"""`).join('\n\n')
}

const BATCH_SCHEMA = {
  type: 'object', required: ['answers'],
  properties: {
    answers: {
      type: 'array',
      items: {
        type: 'object', required: ['g', 'items'],
        properties: { g: { type: 'integer' }, items: { type: 'array', items: { type: 'object' } } },
      },
    },
  },
}

async function readBatches(groups) {
  const numbered = groups.map((g, i) => ({ ...g, g: i + 1 }))
  const parts = [...Array(BATCHES)].map((_, b) => numbered.filter((g) => (g.g - 1) % BATCHES === b)).filter((p) => p.length)
  const answers = await parallel(parts.flatMap((part, b) => ['A', 'B'].map((l) => () =>
    agent(batchReaderPrompt(part), { label: `read:batch${b + 1}:${l}`, phase: 'Re-derive', schema: BATCH_SCHEMA, model: 'sonnet' })
      .then((r) => ({ b: b + 1, l, answers: r ? r.answers || [] : null })))))
  const by = { A: new Map(), B: new Map() }
  answers.forEach((r) => { if (r && r.answers) r.answers.forEach((x) => by[r.l].set(x.g, x.items)) })
  const failed = answers.filter((r) => !r || !r.answers).map((r) => r ? `batch ${r.b} reader ${r.l}` : 'a reader')
  if (failed.length) log(`READER FAILED: ${failed.join(', ')}. Their clause texts are skipped, not clean.`)
  const results = numbered.map((g) => {
    const a = by.A.get(g.g), b = by.B.get(g.g)
    if (!a || !b) return { group: g, skipped: true, reason: 'a batch reader gave no answer for this clause text' }
    return { group: g, arrA: a, arrB: b }
  })
  return { results, answers: answers.filter(Boolean) }
}

const RULINGS = ['real_fault', 'customer_choice', 'internal_field', 'reader_error']

// One skeptic, independent of the readers, rules on every disagreement and opens the code to do it.
async function refuteAll(bundles) {
  const chunks = []
  for (let i = 0; i < bundles.length; i += SKEPTIC_MAX) chunks.push(bundles.slice(i, i + SKEPTIC_MAX).map((b, j) => ({ b, d: i + j + 1 })))
  if (chunks.length > 1) log(`${bundles.length} disputes, so ${chunks.length} skeptics of at most ${SKEPTIC_MAX} each.`)
  const out = await parallel(chunks.map((chunk, ci) => () => {
    const list = chunk.map(({ b, d }) => {
      const row = b.rows[0]
      const choices = choicesFor(row)
      return `[${d}] ${row.tbl} cl ${row.clause}, ${b.rows.length} row(s)\nCLAUSE TEXT:\n"""\n${row.clauseText}\n"""\n` +
        `SHIPPED: ${b.rows.slice(0, 5).map((r) => JSON.stringify(r.predicate)).join('\n')}` +
        `${b.rows.length > 5 ? `\n(and ${b.rows.length - 5} more that differ only in fields nobody disputed)` : ''}\n` +
        `DISAGREED: ${JSON.stringify(b.diffs)}` +
        (choices.length ? `\nCUSTOMER CHOICES ON THIS CLAUSE (the shipped rows hold the starting answer): ${JSON.stringify(choices)}` : '')
    }).join('\n\n')
    const prompt = `You are the skeptic for a verification of the ${AWARD} award. Two blind readers, given only ` +
      `the clause text, derived the fields of each rule below. Where they disagreed with the shipped rule, ` +
      `the disagreement is listed. Rule on EVERY numbered item, one of:\n` +
      `- real_fault: the shipped rule says something the clause does not. Give a severity (high = it changes ` +
      `pay or a finding on a real shift; medium = it would on an unusual one; low = wording or a field ` +
      `nothing reads), who it underpays (a sentence naming the employees, or null if it underpays nobody), ` +
      `and the corrected fields.\n` +
      `- customer_choice: the disagreement is exactly an open question listed on the item, and the shipped ` +
      `rule holds its starting answer. If the clause's words rule that answer out, it is a real_fault.\n` +
      `- internal_field: the field is the engine's wiring and the clause cannot settle it.\n` +
      `- reader_error: the readers misread the clause and the shipped rule follows it.\n\n` +
      `Argue that the shipped rule is wrong first; rule otherwise only when you cannot make the case. Quote ` +
      `the clause words that settle it. ` +
      (SVC ? `The service is at ${SVC}: open the code before saying what the engine does with a field, and ` +
        `quote the file and line. A claim about behaviour with no file and line is not evidence. ` : '') +
      `\n\n${list}`
    return agent(prompt, {
      label: `skeptic:${ci + 1}`, phase: 'Refute', model: 'opus',
      schema: {
        type: 'object', required: ['rulings'],
        properties: {
          rulings: {
            type: 'array',
            items: {
              type: 'object', required: ['d', 'ruling', 'explanation'],
              properties: {
                d: { type: 'integer' },
                ruling: { type: 'string', enum: RULINGS },
                severity: { type: 'string', enum: ['low', 'medium', 'high'] },
                underpays: { type: ['string', 'null'] },
                explanation: { type: 'string' },
                correctedFields: { type: 'object' },
              },
            },
          },
        },
      },
    })
  }))
  const byD = new Map()
  out.forEach((r) => { if (r) (r.rulings || []).forEach((x) => { if (RULINGS.includes(x.ruling) && !byD.has(x.d)) byD.set(x.d, x) }) })
  // A dispute the skeptic did not rule on is null, so its rows count as unresolved, never as cleared.
  return bundles.map((_, i) => {
    const x = byD.get(i + 1)
    if (!x) return null
    return x.ruling === 'real_fault'
      ? { isDefect: true, confidence: x.severity || 'medium', ruling: x.ruling, underpays: x.underpays || null, explanation: x.explanation, correctedFields: x.correctedFields }
      : { isDefect: false, confidence: 'low', ruling: x.ruling, explanation: `${x.ruling.replace('_', ' ')}: ${x.explanation}` }
  })
}

// One derivation per GROUP (a shared clause_text is read once, not once per row that cites it:
// reading it 7 times would waste 6 calls or, worse, give 7 different arrays and make the matching
// arbitrary). One diff per original ROW, one refute per distinct dispute.
const groups = buildGroups(ROWS)
const BATCHED = MODE === 'batched' || (MODE === 'auto' && groups.length > BATCH_ABOVE)
log(`${groups.length} distinct clause texts: ${BATCHED
  ? `batched, ${Math.min(BATCHES, groups.length)} file(s) of clause texts, two readers each, then one skeptic`
  : 'two readers each, then a skeptic per dispute'}.`)
let readerAnswers = null
let groupResults
if (BATCHED) {
  const read = await readBatches(groups)
  groupResults = read.results
  readerAnswers = read.answers
} else {
  groupResults = await pipeline(groups, deriveGroup)
}
const groupResultsByKey = new Map(groupResults.map((r, i) => [groupKey(groups[i].rows[0]), r]))

const diffedAll = ROWS.map((row) => { try { return diffRow(row, groupResultsByKey) } catch (e) { return null } })
const bundles = []
const bundleByKey = new Map()
diffedAll.forEach((d, i) => {
  if (!d || d.skipped || !d.flagged) return
  const k = disputeKey(d)
  if (!bundleByKey.has(k)) { bundleByKey.set(k, { diffs: d.diffs, rows: [], idx: [] }); bundles.push(bundleByKey.get(k)) }
  bundleByKey.get(k).rows.push(d.row)
  bundleByKey.get(k).idx.push(i)
})
const flaggedCount = bundles.reduce((n, b) => n + b.idx.length, 0)
const internalOnlyCount = diffedAll.filter((d) => d && d.internalOnly).length
if (flaggedCount) log(`${flaggedCount} row(s) disagreed with a reader on a legal field, in ${bundles.length} distinct dispute(s). ${BATCHED ? 'One skeptic for them all.' : 'One skeptic per dispute.'}`)
if (internalOnlyCount) log(`${internalOnlyCount} row(s) differ only in internal fields (${Object.entries(INTERNAL_FIELDS).map(([t, f]) => `${t}.${f.join('/')}`).join(', ')}); listed apart, no skeptic.`)
// A skeptic that failed comes back null, and every row in its bundle is then unresolved below.
const verdicts = BATCHED ? (bundles.length ? await refuteAll(bundles) : []) : await pipeline(bundles, refute)
const verdictByIdx = new Map()
bundles.forEach((b, bi) => b.idx.forEach((i) => verdictByIdx.set(i, verdicts[bi] || null)))
const results = diffedAll.map((d, i) => d ? { ...d, verdict: (d.skipped || !d.flagged) ? null : (verdictByIdx.get(i) || null) } : null)

// A row whose diff threw is null. It is a row nobody checked, so it is named, never dropped.
const lostRows = ROWS.map((r, i) => results[i] ? null : `${r.tbl}:${r.clause}#${i}`).filter(Boolean)
const skipped = results.filter((r) => r && r.skipped)
if (skipped.length) log(`${skipped.length} row(s) were not verified: ${[...new Set(skipped.map(s => s.reason))].join('; ')}`)
if (lostRows.length) log(`${lostRows.length} row(s) failed inside the pipeline and got no result: ${lostRows.join(', ')}`)

const clean = results.filter((r) => r && !r.skipped && !r.flagged && !r.internalOnly)
const internalOnly = results.filter((r) => r && !r.skipped && r.internalOnly)
// Flagged but the skeptic failed: NOT the same as cleared. A row that disagreed and then got no
// verdict is unresolved, and must not disappear from the tally the way a null would.
const unresolved = results.filter((r) => r && r.flagged && !r.verdict)
const cleared = results.filter((r) => r && r.flagged && r.verdict && !r.verdict.isDefect)
const defects = results.filter((r) => r && r.flagged && r.verdict && r.verdict.isDefect)

log(`${clean.length} rows agreed across both independent readers and the shipped row. ${internalOnly.length} differ in internal fields only. ` +
  `${cleared.length} disagreed but the skeptic found no real defect. ${defects.length} confirmed. ` +
  `${unresolved.length} disagreed and got no verdict — the skeptic agent failed and these need a re-run.`)

const out = {
  award: AWARD,
  mode: BATCHED ? 'batched' : 'each',
  rowsGiven: ALL_ROWS.length,
  checked: results.filter((r) => r && !r.skipped).length,
  cutByLimit,
  lostRows,
  skippedNoSchema: skipped.length,
  skipped: skipped.map((r) => ({ tbl: r.row.tbl, clause: r.row.clause, reason: r.reason })),
  clean: clean.length,
  internalOnly: internalOnly.map((r) => ({ tbl: r.row.tbl, clause: r.row.clause, diffs: r.internal })),
  // The numbers `npm run verified` records: rows a reader disputed on a legal field, and how many of
  // those the skeptic found to be real faults.
  found: flaggedCount,
  real: defects.length,
  cleared: cleared.map((r) => ({ tbl: r.row.tbl, clause: r.row.clause, note: r.verdict.explanation })),
  unresolved: unresolved.map((r) => ({ tbl: r.row.tbl, clause: r.row.clause, diffs: r.diffs })),
  defects: defects.map((r) => ({
    tbl: r.row.tbl, clause: r.row.clause, clauseText: r.row.clauseText,
    diffs: r.diffs, confidence: r.verdict.confidence, explanation: r.verdict.explanation,
    underpays: r.verdict.underpays || null, correctedFields: r.verdict.correctedFields,
  })),
  // Batched mode only: every reader's raw answers, so the diff can be run again over them after a
  // row is fixed (bin/af-award-verify-batch diff) without paying for new readers.
  readerAnswers,
}

// ---------- the finished report, built here so the turn after the workflow only saves and prints ----------
const L = []
const list = (xs, f) => { if (!xs.length) L.push('- none'); xs.forEach((x) => L.push(`- ${f(x)}`)) }
// Rows that shared one skeptic carry the same words. Print them once and say how many rows they cover.
const collapse = (xs, keyOf) => {
  const seen = new Map()
  xs.forEach((x) => { const k = keyOf(x); if (seen.has(k)) seen.get(k).n += 1; else seen.set(k, { ...x, n: 1 }) })
  return [...seen.values()]
}
const rowsNote = (x) => (x.n > 1 ? ` (${x.n} rows, the same dispute)` : '')
L.push(`## Semantic verification: ${AWARD}`, '')
if (cutByLimit.length || lostRows.length || unresolved.length || skipped.length) {
  L.push('### Not checked (read this first)', '')
  if (cutByLimit.length) { L.push(`**Cut by the limit** (maxRows ${MAX_ROWS}): ${cutByLimit.length} row(s) never reached a reader.`); list(cutByLimit, (x) => x) }
  if (lostRows.length) { L.push(`**Lost**: ${lostRows.length} row(s) failed inside the workflow and have no result.`); list(lostRows, (x) => x) }
  if (unresolved.length) { L.push(`**Unresolved**: ${unresolved.length} row(s) disagreed with a reader and the skeptic never returned. Re-run scoped to these clauses; an unresolved disagreement is not a pass.`); list(out.unresolved, (u) => `${u.tbl} cl ${u.clause}: ${u.diffs.map((d) => d.field).join(', ')}`) }
  if (skipped.length) { L.push(`**Skipped**: ${skipped.length} row(s).`); list(out.skipped, (s) => `${s.tbl} cl ${s.clause}: ${s.reason}`) }
  L.push('')
}
const high = out.defects.filter((d) => d.confidence === 'high')
const lower = out.defects.filter((d) => d.confidence !== 'high')
const defectKey = (d) => JSON.stringify([d.tbl, d.clause, d.explanation])
L.push(`### Confirmed defects, high confidence (${high.length}). These block.`, '')
list(collapse(high, defectKey), (d) => `${d.tbl} cl ${d.clause}${rowsNote(d)}: ${d.diffs.map((x) => `${x.field} shipped ${JSON.stringify(x.shipped)}`).join('; ')}. ${d.explanation}` +
  (d.correctedFields ? ` Corrected: ${JSON.stringify(d.correctedFields)}` : ''))
L.push('', `### Confirmed defects, medium or low (${lower.length})`, '')
list(collapse(lower, defectKey), (d) => `[${d.confidence}] ${d.tbl} cl ${d.clause}${rowsNote(d)}: ${d.explanation}` +
  (d.underpays ? ` Underpays: ${d.underpays}` : ''))
L.push('', `### Cleared disagreements (${out.cleared.length})`, '')
list(collapse(out.cleared, (c) => JSON.stringify([c.tbl, c.clause, c.note])), (c) => `${c.tbl} cl ${c.clause}${rowsNote(c)}: ${c.note}`)
L.push('', `### Internal fields only (${out.internalOnly.length} rows). Not sent to a skeptic: the clause cannot settle these.`, '')
list(collapse(out.internalOnly, (x) => JSON.stringify([x.tbl, x.clause, x.diffs])), (x) => `${x.tbl} cl ${x.clause}${rowsNote(x)}: ` +
  x.diffs.map((d) => `${d.field} shipped ${JSON.stringify(d.shipped)}, readers ${JSON.stringify(d.readerA)} / ${JSON.stringify(d.readerB)}`).join('; '))
L.push('', '### Coverage of this run', '',
  `${out.checked} of ${ALL_ROWS.length} rows handed in were checked (${out.mode} mode): ${clean.length} agreed outright, ` +
  `${internalOnly.length} differ in internal fields only, ` +
  `${cleared.length} cleared, ${defects.length} confirmed defects, ${unresolved.length} unresolved, ` +
  `${skipped.length} skipped, ${lostRows.length} lost, ${cutByLimit.length} cut by the limit. ` +
  `Compare the rows handed in against COUNTED from af-award-verify-rows, and name every excluded row beside this. ` +
  `For the record: --found ${out.found} --real ${out.real}.`)
out.report = L.join('\n')

return out
