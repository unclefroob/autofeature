## Step 1: Acquire the award's own words

```bash
npm run award:fetch -- <CODE>
npm run award:load
```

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
