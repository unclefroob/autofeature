## Step 1: Acquire the award's own words

```bash
npm run award:fetch -- <CODE>
npm run award:load
npm run nes:fetch && npm run nes:load     # the Fair Work Act sections the rules cite
```

Load the Act as well as the award, every time. Rules cite sections of the Fair Work Act (the
National Employment Standards: s62 for reasonable additional hours, s117 for notice), and `verify`
checks every cited section against the text the database holds. **A `verify` failure on an Act
section is a stale local copy of the Act, not a fault in the mapping.** On 24 December 2026 the
committed seed held 72 sections, s67 to s125B, fetched division by division long before; three rules
citing s62 failed `verify` on an untouched `master`. `nes:fetch` gets the whole compilation (109
sections, s59 to s131). Load it, run `verify` again, and say in the state file which compilation
it is. Do not add the section to an exceptions list to make `verify` pass: the rule is right and the
copy was old. The seed regenerated at Step 8 then carries the whole Act.

Then confirm what landed, because the fetcher has been wrong before (three
clauses once went missing when inline tags stopped being replaced by spaces, and
seven schedule roots vanished behind a regex that required whitespace):

```sql
SELECT count(*) AS clauses,
       count(*) FILTER (WHERE text = '') AS headings_only
  FROM fwc_clause WHERE award_code = '<CODE>';
SELECT clause, heading FROM fwc_clause
 WHERE award_code = '<CODE>' AND clause ~ '^[A-G]$' ORDER BY clause;
```

Every schedule the award has must appear. If schedules are missing, fix the
fetcher before going further, and say so in the state file.

Add the checksum line to `data/raw/CHECKSUMS.txt` with the retrieval date, the
source URL and the operative date the loader captured. **That line is what pins
which version of the award the rules were checked against**, and it is the only
part of the source material that gets committed.

`load-award-text.ts` refuses when the fetched text's operative date does not
match the version the rate extracts rest on. The library serves whatever is in
force TODAY, so a refusal means a variation has landed since the workbooks were
released, and the text would be from a version of the award the figures do not
describe. **Stop and report; never bypass the check.** Text from the wrong
version is worse than no text, because it reads as verified.

### Set the base every later build starts from

With the text in, and before any rule of this award is written:

```bash
af-award-build <CODE> --set-base
```

`rules:load` is a dated change: it needs `--from` and `--reason`, it closes and opens rows from that
date, and it takes an award's first rows once, with `--initial`. A bare `npm run rules:load` is refused
(`LOAD_FROM_REQUIRED`), and so is a second `--initial` (`LOAD_NOT_INITIAL`). An award being written is
loaded dozens of times, and each of those is a first load. So from here on, **`af-award-build <CODE>` is
how the award's files get into a database**: it copies the base, applies the migrations, loads the
award with `--initial`, and points `af-award-db local` at the copy. It takes about 15 seconds. It never
drops a copy, and says how many there are.

Write the base's name into the state file.
