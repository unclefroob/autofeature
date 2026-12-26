## Step 0: Preflight

Resolve the service repo and record exactly what passes and fails **before**
anything is added to it. Without that, a mapping that broke a test cannot be told
from one that found it broken.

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
   means loaded. Otherwise, with the Commission's workbooks in `data/raw`, `af-award-db local -- npm run
   db:reset`; without them, `af-award-db local -c 'npm run db:up && npm run db:from-backup --
   db/seed/award-snapshot.dump'`. None of those scripts load `.env` on their own (there is no dotenv
   here); `af-award-db` loads it in the same call.

   Where the machine has no podman, a local Postgres 16 stands in for the container. Put its address and
   its `psql` in the working copy's own `.env` (git ignores it), as `DATABASE_URL=...` and
   `PATH=<folder holding psql>:$PATH`. An address exported in one Bash call is gone in the next, and one
   left in the environment beats the copy `af-award-build` chose.

   The suite writes, so it refuses to run against the database named `award`. Run it against a copy
   (`npm run db:test-up`, or any other name in `DATABASE_URL`).
3. `npm run verify` passes. Where it fails only on sections of the Fair Work Act, the database's copy
   of the Act is older than the rules citing it: `npm run nes:fetch && npm run nes:load`, then
   `verify` again (Step 1 says why). That is the one failure here that is fixed rather than stopped on.
4. **Record the suite by name.** The suite does not pass in full on every machine:
   a workbook that is not there, a port, a date that has passed. On 23 December 2026
   an untouched `master` had 49 failures of 12,288. So the baseline is a list of
   names, kept as a file, and the final run is compared with it by name
   (`af-award-failures`, Step 8). A count is not a baseline: 48 failures against 49
   can hide six new ones, and did. Follow `orchestrator/run-limits.md`
   for every test, build and load command in this pipeline: each one goes through
   `af-run`, which sets the time limit, keeps the log under `.autofeature/logs/`
   and prints the end of it with one verdict line. Give the Bash call
   `timeout: 600000` or `run_in_background: true`:

   ```bash
   af-award-db local -- af-run --kind tests --log .autofeature/logs/baseline-test.log -- npx vitest run \
     --reporter=default --reporter=json --outputFile.json=.autofeature/logs/baseline-test.json
   ```

   A run that timed out, went silent or wrote no JSON is not a baseline. A run that finished with
   failures is one: put the count and the names in the state file, and say in one line each what they
   have in common. **A failure nobody can explain in a test about pay stops the run**, because the
   snapshot and the price samples below rest on it.

4b. **Snapshot every award already mapped**, and commit the result before a line
   of the new award is written:

   ```bash
   af-award-db local -c 'for a in $(npx tsx -e "import{awardsWithEnumerations}from\"./src/awards/enumerations\";console.log(awardsWithEnumerations().join(\" \"))"); do
     npm run snapshot -- "$a"
   done'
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
   # (set it in the SAME Bash call, it does not carry over): npm run db:remote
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

If `verify` fails or a snapshot moves, **stop and report**. Do not map on top of either.

With the baseline recorded, branch now, not at ship: `git checkout -b award/<code-lowercase>`.
Everything from Step 1 onward happens on the branch, so main never carries a
half-mapped award.
