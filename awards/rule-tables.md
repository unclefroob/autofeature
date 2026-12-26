---
name: award-rule-tables
purpose: What the rule_* vocabulary can and cannot express. The reference for the expressiveness triage.
status: CUSTOM
---

# The rule vocabulary — what it can say

Use this to triage every pay-affecting or roster-affecting clause of a new award
into one of three buckets.

- **Expressible** — an existing table can say it. Write the row.
- **Needs a capability** — the concept is sound but no table has a field for it.
  Costs a schema change, an engine change and a test. Scope it explicitly or
  refuse it.
- **Refuse** — modelling it faithfully is not possible, or the award defers to
  something outside the system. Write the refusal, cite the clause, move on.

**This file explains the tables people get wrong. The database is the list.** On 23
December 2026 there were 38 and this file named 18. Before saying a clause needs a
capability, read what exists, with each table's own description, and every closed
list as it stands:

```bash
af-award-db local -- psql_query "SELECT c.relname || ': ' || coalesce(obj_description(c.oid), '(no description)') FROM pg_class c WHERE c.relkind = 'r' AND c.relname LIKE 'rule\\_%' ORDER BY 1"
af-award-db local -- psql_query "SELECT conrelid::regclass || ' ' || pg_get_constraintdef(oid) FROM pg_constraint WHERE contype = 'c' AND conrelid::regclass::text LIKE 'rule\\_%' AND pg_get_constraintdef(oid) LIKE '%ARRAY%' ORDER BY 1"
```

A concept the data model has no field for has **no interpretation, right or
wrong, and will never produce a finding**. That is why the ledger of what cannot
be expressed matters as much as the rules that can.

---

## Pricing

### `rule_clause_group` — which published table covers whom

Keys on employment type (`full_time` | `part_time` | `casual`), worker type
(`standard` | `shiftworker`), hour type (`ordinary` | `overtime`) and employee
kind (`adult` | `junior` | `apprentice` | `adult_apprentice`), with an optional
award-specific `variant`.

Exactly one clause may answer any given employee-and-hour question within one
instrument at one moment, enforced by a unique index.

`rate_adjustment_pp` adds percentage points to the published rate and marks the
result `derived`. It exists solely because General Retail publishes no casual
overtime table. **Check whether the new award publishes one before reaching for
it.** MA000003 publishes casual overtime at A.2.2, so it should not need this at
all, and `verify.ts` check 6 will complain if a mapped clause has rows with no
published figure.

Cannot express: a rate that depends on anything other than these five facts.

### `rule_condition` — when a named condition applies

The only judgement in the system. Predicates available:

| Field | Says |
|---|---|
| `days_of_week` | which days, 0 = Sunday, null = any |
| `time_from` / `time_to` | a local wall-clock window, half-open, `from` after `to` reads as crossing midnight |
| `public_holiday` | must be, must not be, or either |
| `ot_hours_from` / `ot_hours_to` | a band in hours **into that day's overtime**, not into the shift |
| `worker_type` | shiftworkers, everybody else, or either |
| `whole_shift` | evaluate against the shift START and apply to every hour, so a loading earned at 6.00 pm carries past midnight rather than reverting when the clock does |
| `requires_attribute` / `excludes_attribute` | a fact about the employee, where two windows would otherwise both match |
| `clauses` | restrict to one clause's table, for when the Commission's own strings differ in case between two tables |
| `priority` | highest wins, which is how a public holiday outranks the Sunday it falls on |

`penalty_description` is matched **verbatim** against `fwc_penalty`. Names carry
em dashes and curly apostrophes. Copy them from the extract, never retype them.

Cannot express: a condition that depends on the previous shift, on cumulative
hours other than the day's overtime, on the roster pattern, or on anything the
engine would have to look outside the shift to know.

### `rule_span` — the ordinary-hours span, per day

One row per day of week, optionally per worker type. **An hour outside it is
overtime however short the shift**, which is the other way an hour becomes
overtime and has nothing to do with how long somebody worked.

Absence of a row for a day means no ordinary hours may be worked that day, which
is a defensible reading of an absent row and a terrible thing to arrive at by
accident. `verify.ts` check 7 fails an award with fewer than seven days.

Cannot express: a span that varies by store type or trading hours without the
employer asserting it. Retail's cl 15.2 late-trading limbs are handled by
`src/engine/spanLimbs.ts` off an employer assertion, because nothing in the
service knows a newsagency from a hardware store.

### `rule_overtime_threshold` — where ordinary hours end

`daily_hours`, `long_day_hours` (the higher figure allowed on one nominated day
a week), `weekly_hours`, per employment type.

Where the award allows a concession that needs a roster to apply, do not model
it. Not modelling it **over**-reports overtime, and under-reporting overtime is
under-paying. State the choice in the note.

### `rule_junior_band` — turning an age into a published classification name

Maps an age, and optionally a length of service, to the verbatim classification
string the extract uses. Verified against `fwc_classification` at load.

Refuse rather than fall back where the Commission publishes junior rows for only
some levels. Falling back to the adult rate invents a rate.

---

## Roster

### `rule_roster` — what a roster may not do

**`kind` is a CLOSED vocabulary with a `CHECK` constraint.** An award needing a
kind that does not exist is refused rather than approximated. Adding one is a
code change with a test, never a configuration change.

The kinds implemented today are the `rule_roster` line of the second query above (47 on 23 December
2026; a list kept here fell to half of them). What each `value` holds is in
`src/engine/roster/types.ts` and, for the less obvious, `ROSTER_KIND_NOTES` in
`workflow-scripts/award-verify.js`.

Every rule declares `window_days`, the surrounding roster it needs either side.
Given less, the engine reports `unevaluated`, never compliant.

`overtime_consequence` is `none` or `whole_day` and nothing else. There is
deliberately no `excess_hours`, because the daily ordinary-hours cap already
converts its excess through `rule_overtime_threshold` and a second path to the
same conversion would double-count it. **Only a rule that can NAME the breaching
day may carry a pay consequence.**

Concepts that were missing once and now exist, so check them before asking for a
capability: split shifts (`max_split_spread`, and the `allowance.split_shift` term),
annualised wages (`rule_annualised_wage`), rostered days off (`rdo_minimum`,
`rdo_notice`, `rdo_continuous_hours`, `cycle_ordinary_hours`), time off instead of
overtime (`rule_toil` and the app's ledger), and from Hospitality a meal break the employee asks for
(`elective_meal_break`), a class of employee who may not be put on shiftwork (`no_shiftwork`) and
remote catering cycles (`remote_catering_cycle_hours`).

Common concepts with **no kind today**, which a new award may need. Each is a
capability decision, not a configuration one:

- sleepovers and on-call or standby periods
- 24-hour care and other whole-of-day engagements
- minimum breaks between roster cycles rather than between shifts

### `rule_break_entitlement` — what a shift of a given length is OWED

Bands over hours worked, inclusive at both ends, resolving to the higher band at
a boundary. Carries `hours_from_exclusive` for the awards whose table does not
read the same way at every boundary.

Distinct from the roster rules on purpose. The roster rules say what a roster may
not do; this says what an employee is owed, and a shift can satisfy every
prohibition while still shorting somebody a rest break.

### `rule_break_placement` — where the breaks GO

For awards that forbid a break in the first or last hour, forbid combining a rest
break with a meal break, cap hours worked before one, or want a rest break in
each half of the shift. Needs break TIMES, and a caller sending only a total gets
these back `unevaluated`.

---

## Allowances

### `rule_allowance` — what makes an allowance payable

The amounts stay in the Commission's tables. This says what triggers one.

`trigger` is closed: `employee_attribute`, `location_attribute`, `shift_event`,
`claim`. `unit` is closed: `per_hour`, `per_shift`, `per_day`, `per_week`,
`per_occasion`, `per_km`.

**Nothing is inferred.** Whether somebody holds a first aid certificate is a fact
about them that the service has no way to know and no business guessing.

`all_purpose` marks an allowance that is added to the base **before** penalties
rather than listed beside them. Retail has none. Where an award does have them,
they change the rate every penalty is calculated on, and listing one beside the
rates would understate every penalty on the shift. **The service refuses
all-purpose allowances today.** An award with them needs that refusal honoured
or the capability built deliberately, and it is the single most consequential
capability gap in the vocabulary.

---

## Leave, termination, pay administration

`rule_leave` carries `source` (`nes` or `award`) because "the Act says" and "the
award says" are different claims, and a citation that blurs them is worse than
none. `accrual_method` is closed: `progressive`, `upfront_annual`,
`per_occasion`.

Note `days_per_occasion` versus `hours_per_occasion`. They are not convertible
and treating them as though they were is a live underpayment. A "period of up to
48 hours" is elapsed time, two whole calendar days of being absent, not two days
of rostered hours.

`rule_notice_period`, `rule_notice_uplift`, `rule_redundancy_pay` and
`rule_job_search` cover termination, mostly from the NES with the award's uplift
where it has one. `rule_pay_cycle` and `rule_superannuation` cover pay
administration. `rule_supported_wage` covers the Supported Wage System.

## Tables an award is easily shipped without

Closure asks about none of these. `af-award-compare` does.

| Table | Holds |
|---|---|
| `rule_clause_label` | the clause this award gives each thing the engine checks. Every finding, refusal and screen reads its citation here |
| `rule_figure` | the figures the engine applies that are not rates: days of notice, weeks, percentages. Marked as the award's or as Rosterio's assumption |
| `rule_award_term` | how one of this award's clauses is built, read by key: overtime meals, split shifts, leave in advance, short notice deductions, accident pay |
| `rule_evidence_kind` | the name of each record and when it applies |
| `rule_allowance_relation` | allowances paid together, as alternatives, or one instead of another |
| `rule_toil`, `rule_higher_duties`, `rule_leave_loading` | time off for overtime, higher duties, and leave loading |
| `rule_apprentice_table`, `rule_classification`, `rule_annualised_wage`, `rule_flexibility_term`, `rule_span_limb` | only where the award has the clause |
| `rule_termination_variation`, `rule_supported_wage` | redundancy variations and the Supported Wage System schedule |

`rule_reference_figure` is for places with no Australian award. `rule_adjustment` is the customer's
own changes, never written by a mapping. `rule_load`, `rule_key_move` and `rule_consequence_cutover`
are the service's own records.

Outside the database: the customer's choices (`src/rules/readings/`), the questions it asks
(`src/rules/facts/`), and which rule controls each clause (`src/rules/clause-control.json`).

## Procedural obligations

`rule_evidence` and `declaration` hold the clauses that are things an employer
must **do** rather than pay. Coverage, individual flexibility arrangements,
consultation, dispute resolution, record-keeping. Modelled as an evidence
contract with named conditions that must each be asserted, kept with an author
and a date, and reported as gaps rather than computed.

This is the right destination for any clause where the honest answer is that the
employer knows and the service cannot. It is a `By design:` disposition, not a
`Pending:` one.
