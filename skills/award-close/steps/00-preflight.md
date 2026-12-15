## Step 0: Preflight

Resolve the service exactly as `award-map` Step 0 does: `cd "$(af-award-db path)"`.

The service folder, its branch and state are already under "Where things stand" in the main file. Run the `af-award-db path` command below only if that block is missing or out of date. Every numbered check below still runs, because that block is a snapshot, not proof.

**Every call that touches the database goes through `af-award-db local`** (`-c '<commands>'`, or
`-- <one command>`). Each Bash call is a fresh shell, so nothing set up in one call survives to the next;
the script loads `.env`, prints which database it is using, refuses anything that is not local, and makes
`psql_query` and `npm run` work inside the call. There is no system `psql` on this machine. Slow
commands (`npm test`, `npm run verify`, builds, loads) follow `orchestrator/run-limits.md`: each goes
through `af-run`, which sets the time limit, keeps the log under `.autofeature/logs/` and prints the end
of it with one verdict line. Give the Bash call `timeout: 600000` or `run_in_background: true`. For
example:

```bash
af-run --kind tests --log .autofeature/logs/close-test.log -- npm test
```

This command works on the local database. If it is ever pointed at the deployed one, that is promotion
and belongs to `award-map` Step 9.5 and `af-award-db prod`.

1. `git status --porcelain` clean, or the user confirms the tree.
2. Database up and loaded; `npm run verify` and `npm test` both green. Record the
   test count.
3. **Snapshot every mapped award and confirm no diff:**

   ```bash
   for a in $(npx tsx -e 'import{awardsWithEnumerations}from"./src/awards/enumerations";console.log(awardsWithEnumerations().join(" "))'); do
     npm run snapshot -- "$a" -- --check
   done
   ```

   Anything moving here moved before this command started. Resolve it first —
   from this point on the snapshot is the only thing that distinguishes "I broke
   the other award" from "it was already like that".

4. The award has an enumeration (`src/awards/<CODE>/enumeration.ts`). Without one
   this is the wrong command; the award has not been read and `award-map` is.

Branch: `award/<code-lowercase>-close`.
