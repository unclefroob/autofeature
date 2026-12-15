## Step 0: Preflight

Resolve the service repo and prove the baseline is green **before** anything is
added to it. A mapping built on top of a red suite cannot be told from a mapping
that broke it.

The service folder, its branch and its state are already under "Where things stand" in the main file; still run both lines below, because they prove which database this run will use.

```bash
cd "$(af-award-db path)" && pwd   # the service path; write it into the state file
af-award-db which                 # the database the local steps will use
```

**Every step that touches a database goes through `af-award-db`**, a script the plugin puts on the path:
`af-award-db local -c '<commands>'` (or `af-award-db local -- <one command>`) for the local database,
and `af-award-db prod ...` only in Step 9.5. It changes to the service folder, loads `.env`, prints which
database it is about to use (host only, never the password), refuses with a `STOP:` line if that is not
the database asked for, and makes `psql_query "<sql>"`, `apply_sql <file>` and `npm run ...` work inside
the call. Each Bash call is a fresh shell, so nothing set up in one call survives to the next; this is
what makes every call say where it is pointed instead of trusting an earlier one.

There is deliberately no system `psql` here. `psql_query` and `apply_sql` come from the service's
`scripts/lib/psql.sh`, which routes through a throwaway container; a bare `psql` will not exist to run.
The `sql` blocks below are run as `af-award-db local -- psql_query "<the sql>"`.

Then, in order, stopping on the first failure:

1. `git status --porcelain` is clean, or the user confirms the working tree.
2. Database up and loaded. Check it directly rather than via the service's
   `/health`, because nothing says the service is running during a mapping:
   `af-award-db local -- psql_query "SELECT count(*) FROM fwc_penalty"` returning thousands of rows
   means loaded. Otherwise `af-award-db local -c 'npm run db:up && npm run db:load && npm run award:load
   && npm run nes:load && npm run rules:load'`. None of those scripts load `.env` on their own (there is
   no dotenv here); `af-award-db` loads it in the same call.
3. `npm run verify` passes.
4. `npm test` passes. Record the test count in the state file. It is the baseline
   the final run is compared against. Follow `orchestrator/run-limits.md`
   for every test, build and load command in this pipeline: each one goes through
   `af-run`, which sets the time limit, keeps the log under `.autofeature/logs/`
   and prints the end of it with one verdict line. Give the Bash call
   `timeout: 600000` or `run_in_background: true`:

   ```bash
   af-run --kind tests --log .autofeature/logs/baseline-test.log -- npm test
   ```

   `af-run: PASSED` is a pass. Any other verdict is handled as `orchestrator/run-limits.md` says.

4b. **Snapshot every award already mapped**, and commit the result before a line
   of the new award is written:

   ```bash
   for a in $(npx tsx -e 'import{awardsWithEnumerations}from"./src/awards/enumerations";console.log(awardsWithEnumerations().join(" "))'); do
     npm run snapshot -- "$a"
   done
   git status --porcelain test/fixtures/snapshot-*.json   # expect empty
   ```

   A snapshot is every priced answer an award gives across the cross-product of
   classification, employment type, age and shift shape — the combinations
   nobody wrote a test for. `test/snapshot.test.ts` compares against it on every
   run.

   Output that moves HERE, before any new work, is not the new award's doing. It
   means the committed snapshot was stale or the local database differs from the
   one it was written against, and either has to be resolved now, because from
   this point on the snapshot is the only thing that can tell "the new award
   changed the old one" from "it was already like that".

   Non-empty output at this step is a Step 0 failure like any other. Do not
   regenerate to make it quiet.

   **An award mapped before the snapshot existed has no honest baseline here.**
   Writing one now freezes whatever it currently answers, regressions included,
   and the file then reads as evidence when it is only a starting point. Say so
   in the state file the first time, or reconstruct the real baseline:

   ```bash
   git worktree add --detach ../award-pre-mapping "<commit before the last mapping began>"
   af-award-db local -- psql_query "CREATE DATABASE award_baseline"   # a second, isolated database
   # in the worktree, with DATABASE_URL pointing at award_baseline
   # (set it in the SAME Bash call as each npm run below, it does not carry over):
   #   npm run db:schema && npm run db:load && npm run award:load \
   #     && npm run nes:load && npm run rules:load
   # then run the same matrix through the OLD engine and diff the two files
   ```

   `data/raw` is not committed, so symlink it from the working repo or the load
   finds nothing and the comparison is against an empty award.

   This is worth doing rather than assuming. Run against the award already in
   production it found no pricing regression across 1920 answers — and it also
   found that the harness itself was refusing every leave cell on a bad input,
   and that one engine's refusal code varied between identical calls. Both were
   invisible to a suite of a thousand passing tests.
5. The award exists in the extract:
   ```bash
   af-award-db local -- psql_query "SELECT award_code, name, version_number FROM fwc_award WHERE award_code = '<CODE>'"
   ```
   No row means the code is wrong or the workbooks are stale. Stop.
6. Nothing is already mapped:
   ```bash
   af-award-db local -- psql_query "SELECT count(*) FROM rule_clause_group WHERE instrument_id = '<CODE>'"
   ```
   Non-zero means this is a re-run. Switch to `resume` semantics rather than
   deleting anything.

If the baseline is red, **stop and report**. Do not map on top of failing tests.

With the baseline green, branch now, not at ship: `git checkout -b award/<code-lowercase>`.
Everything from Step 1 onward happens on the branch, so main never carries a
half-mapped award.
