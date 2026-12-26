## Step 2: Pull every predicate-bearing row, and gate on the count

Workflow scripts have no database access, so the rows are fetched here and handed to the workflow as
`args`. The query is `${CLAUDE_PLUGIN_ROOT}/awards/verify-rows.sql`: one branch per table, its
`jsonb_build_object` shaped to match `db/schema.sql` field for field, because the diff in the workflow
is only meaningful if the field names line up exactly.

```bash
af-award-verify-rows <CODE> [--tables rule_condition,rule_span] [--clauses 15,15A]
```

It writes `.autofeature/awards/<CODE>/verify-args.json` (the Workflow's `args`) and
`verify-excluded.json` in the service, and prints `COUNTED`, `PULLED`, every excluded row with its
reason, the number of distinct clause texts (which is what the run costs), and the gate.

The rows are the **current** reading only (`operative_to IS NULL`). An award re-mapped after a variation
keeps its closed historical rows beside the current ones (see "Re-authoring after a variation" in
`award-drift.md`). Verifying a historical version is a deliberate, separate request: copy the SQL file
and swap `operative_to IS NULL` for `operative_from <= '<AS-OF DATE>' AND (operative_to IS NULL OR
operative_to > '<AS-OF DATE>')`.

### The gate. Any part failing stops the run before the Workflow is invoked (exit 3).

`COUNTED` is the service's own count of this award's predicate rows, the one `predicateFingerprint`
hashes and `closure` quotes, so it filters neither `clause_text` nor `operative_to`. `PULLED` is what
this command can read. Once, fifteen rows sat inside a fingerprint of ninety-two while a run verified
seventy-seven, reported "77 rows", and was recorded as the award's verification. Advice to "find out
why for every missing row" was addressed to whoever was reading, and nobody was, so the script checks:

1. **The tables in `verify-rows.sql` are exactly `PREDICATE_TABLES`** in the service. A table missing
   from the query is not reported as skipped (the workflow can only skip what it was handed), so the
   coverage line reads clean while the table is invisible.
2. **`COUNTED = PULLED + EXCLUDED`.**
3. **No row is `COUNTED BUT UNREADABLE`.** A predicate row with no `clause_text` is one the service
   counts and this command cannot check, because there are no words to check the fields against. It is
   a hole in the verification with a row inside it. The fix is upstream: `npm run award:load` if the
   award text was never loaded, or writing the transcription into the row. Then run Step 2 again.

4. **Every kind and unit the rows use is in the workflow's own lists.** The readers choose from
   closed lists kept in `workflow-scripts/award-verify.js` (`ROSTER_KINDS`, `BREAK_PLACEMENT_KINDS`,
   `ALLOWANCE_UNITS`), which are copies of the service's. A row whose kind is missing from a list
   cannot be re-derived, so both readers answer something else and a correct row reads as a defect.
   The lists went stale twice, at 24 of 46 roster kinds and 5 of 11 break placement kinds, and
   nothing said so. Add the missing value to the script, with what its `value` holds, then run Step 2
   again.

`superseded` rows are a legitimate exclusion and are still named, which keeps "legitimate" from quietly
absorbing case 3. Both numbers go in the report and in the `--note` in Step 5 (`verified 77 of 92
predicate rows, 15 superseded`), so that "verified 77 rows" can never be read as "verified the award".
`--tables` and `--clauses` scope `COUNTED` the same way as the pull.

One thing the gate cannot see: a predicate-bearing table in **neither** the SQL file nor
`PREDICATE_TABLES`. That is `verification-scope.test.ts`'s job in the service, and it is why
`verify-rows.sql` keeps one `FROM rule_xxx` per line.

A near-empty result usually means `award-text.sql` has not run yet: `clause_text` is null on everything,
and there is nothing to check the words against.
