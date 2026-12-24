---
name: award-service-conventions
purpose: Authoritative context on rosterio-compliance-service for any award-mapping run
status: CUSTOM
---

# rosterio-compliance-service — conventions

Read this in full before touching an award. It is the shape of the thing being
extended, and almost every rule in it exists because something went wrong once.

## The one idea

Two layers, and the boundary between them is the whole design.

| Layer | What it is |
|---|---|
| `fwc_*` | The Commission's own extracts, mirrored one row to one row. Never hand-edited, never interpreted. If a figure here is wrong, it is wrong in the published data. |
| `rule_*` | Our reading. When a named condition applies, where the span of ordinary hours falls, what makes an allowance payable, what a roster may not do. This is the only place judgement lives, and it is per-award. |

Pricing is a **lookup, not a calculation**. The Commission has already done the
multiplication and publishes a dollar figure for every combination of
classification, employee type and named condition. The only thing left to get
wrong is which row to look up.

That has a direct consequence for mapping. **Never write a rate.** A rule names
a `penalty_description` verbatim and the engine fetches the Commission's figure
behind it. A rule that carries a number the Commission did not publish is a
defect even when the number is right, because next July it will be wrong and
nothing will say so.

## What is already award-agnostic

- **All 155 awards' rates are already loaded.** The five FWC workbooks are
  all-award extracts and `scripts/load.ts` creates an `instrument` row per award
  code. A new award needs no data import.
- **`scripts/rules-load.sh` loops over every directory under `src/awards/`.** A
  new `src/awards/<CODE>/` folder is picked up with no code change.
- **`scripts/verify.ts`, `scripts/closure.ts`, `test/coverage.test.ts`,
  `test/golden/published-rates.test.ts` and `test/snapshot.test.ts` walk every
  mapped award** (one with an `enumeration.ts`), not just retail.
- **The ordinary week comes from the award's own rows** (`weeklyDivisorOn`,
  `src/data/award-figures.ts`), not from a 38 in the code.
- **Facts about how one award's clause is built are rows** in `rule_award_term`,
  read by key (`src/data/award-terms.ts`). The engine asks for a term and never
  which award it is.

## What is NOT yet award-agnostic

Counted on 23 December 2026. `af-award-compare <CODE>` lists the current ones under
`CODE`; trust it over this table.

| Where | What | Bites when |
|---|---|---|
| `src/engine/employeeFacts.ts` | classification levels filtered with `classification_level ~ '^[0-9]+$'` | the award's levels are not plain integers (grades, pay points, named levels) |
| `src/rules/facts-applies.ts` | award codes in the conditions for asking a question | this award has the clause and is not named, so the question is never asked |
| `src/rules/readings/`, `src/rules/facts/`, `src/rules/clause-control.json` | written per award, or as a list of awards | always. A missing entry is silent: the choice or question is not offered |
| `test/` | many files name a fixed set of awards | always. A test that does not name an award passes without looking at it |
| `src/data/rates.ts` | a classification looked up by award, rate type and level number (or name), first row taken | the award has more than one pay table sharing level numbers or names (Hospitality: general, casino and hotel managers). Found on Hospitality, 24 December 2026; read the lookup on your branch. Step 3 checks the award; the name is then the value, and an ambiguous match must refuse |
| shared code generally | a clause NUMBER from the first award mapped (`17.7` for the training wage, `11.4` for casual pay) | always on the next award: the same rule sits at another number. Read the award's own label or term instead |
| notes in shared pricing and roster code | an award's name in a sentence ("For General Retail that is ...") | on every other award's answer. Step 6 greps for them |

## File layout for an award

Every award is a directory of SQL under `src/awards/<CODE>/`, applied in the
order of the `PARTS` list in `scripts/rules-load.sh`. **The order is load-bearing,
and that list is the only one**: it had 42 files on 23 December 2026, each with a
comment saying what it holds and why it sits where it does. Read it. A copy kept
here went out of date by half. Only `rules.sql` is required; an award that does not
have a part simply has no file, **which nothing reports**. `af-award-compare` is what
notices that every other award has one.

Beside the SQL: `enumeration.ts` (the clause list), `test-shifts.ts` (a shift that
earns each published condition), and `verification.json` and `clause-audit.json`,
which the record commands write.

`award-text.sql` and the `coverage-*` files after it go **last**, in the order listed.
Run them earlier and they classify rows that later files then rewrite.

## Doctrine

**A refusal is a 422 with a code, never a zero.** The single most damaging thing
the predecessor engine did was price an unpriceable shift at $0 and let it
through payroll. Where the award needs something that cannot be modelled
faithfully, the answer is a refusal with a reason, not an approximation.

**`published` versus `derived`.** A rate read straight from the Commission's
table is marked `published`. Anything the engine had to compute is `derived` and
must be justified by a clause and checked against a second answer key. Retail
needs exactly one derivation, casual overtime, because Part B publishes no
casual overtime table. `verify.ts` check six fails if a mapped clause has rows
with no published figure, so derivations cannot spread quietly.

**The roster-rule vocabulary is CLOSED.** `rule_roster.kind` has a `CHECK`
constraint listing every kind the engine implements. The schema comment states
why in terms worth repeating: the failure mode of every configurable award
engine is that an award needs something the format cannot express, a flag gets
added, and after thirty awards nobody understands the interaction. **Adding a
kind is a code change with a test, never a configuration change, and an award
needing a kind that does not exist is refused rather than approximated.**

The same closed-vocabulary rule applies to `rule_allowance.trigger` and `.unit`,
`rule_leave.accrual_method`, and `rule_roster.overtime_consequence`.

**Unevaluated is not compliant.** Every roster rule declares how much
surrounding roster it needs in `window_days`, and reports `unevaluated` when it
was not given enough. A rule that silently returns "fine" because it lacked the
data to say otherwise is the exact quiet wrongness the service exists to avoid.

**Nobody writes to the award layer.** An employer's variations live on their own
instrument, which chains out to the modern award at the root. That is what keeps
the annual wage review a data reload rather than a migration.

**Readings the award leaves open are the customer's choice, not gaps and not
ours.** Where the award can honestly be read two ways, the question is written in
`src/rules/readings/` with every option and what it does, and the customer picks.
The one it starts from never pays an employee less. `docs/award-rules.md` has the
mechanism, and the constraint that only a rule which can NAME the breaching day
may carry a pay consequence.

**Re-authoring after a variation never deletes a superseded row.** Every
`rule_*` table carries `operative_from`/`operative_to`, and the engine resolves
against them — a shift dated before a variation is meant to still price against
the reading that was actually in force then. A database trigger refuses any write
to an award's rule rows outside a recorded load, so the way to change them is a
**dated load**: `npm run rules:load -- --award <CODE> --from <date> --reason "..."`
applies the files to a private copy, compares, closes what changed on that date
and opens the new rows from it. Rows that did not change keep their ids. Always
`--dry-run` first. An award's first load is `--initial`. Rows that end and start on
a date of the award's own (a rate from 1 December) carry those dates in the files,
because a fresh database is built from the files alone. See `docs/deploy.md`,
"Loading changed award rules", and `award-drift`. Any completeness check answering
"is the CURRENT reading correct" must filter `operative_to IS NULL`; any check
answering "was this clause ever read" must not, since a clause doesn't stop being
read because its reading later changed.

**A fix is not dated; a change of default is.** A corrected rule takes effect the day
it is released. Only a change to what Rosterio starts a customer on waits for a
Monday, because a default never changes inside a pay week.

## Commands

```bash
npm run db:up                    # Postgres in podman
npm run db:load                  # the five workbooks
npm run award:fetch -- <CODE>    # the award's own words, from the FWO library
npm run award:load               # into fwc_clause
af-award-build <CODE>            # a fresh local database with this award's files (plugin)
npm run rules:load -- --award <CODE> --from <date> --reason "..." --dry-run   # a dated change
npm run rules:same -- --other <url> --award <CODE>   # are two databases' rules the same
npm run migrate                  # pending migrations, once each
npm run verify                   # our reading against the Commission's data
npm run closure -- <CODE>        # read, checked, audited: three verdicts
npm run snapshot -- <CODE>       # what the award answers now, recorded
npm test                         # every test, against a real loaded database (not one named `award`)
```

Raw source files are **not committed** (they are the Commission's to distribute).
Their checksums go in `data/raw/CHECKSUMS.txt`, which is committed, and that file
is what pins which version of the award the rules were checked against. Adding an
award means adding its line there.
