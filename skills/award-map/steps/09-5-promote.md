## Step 9.5: Promote — HARD CHECKPOINT

**Merging the PR does not put the award anywhere.** Code and data deploy
separately: `gcloud run deploy` ships the engine, which carries zero award
data by design; the rules just merged to main live only in the git repo until
someone loads them into a real database. And **there is one deployed
database, not a staging and a production one** — `docs/deploy.md` describes a
single Cloud SQL instance (`rosterio-award`) behind the one Cloud Run service
that `shiftos-api` calls for real payroll. The first time this award's rules
get loaded remotely, it is directly into what real customers price shifts
against. Treat this step with that weight — it is a hard checkpoint in
`mode:automated` too, and nobody proceeds past it without the user's explicit
go-ahead.

This is the minimum-viable version of this step: it makes the existing,
real promotion mechanism an explicit, gated part of the pipeline, rather than
an assumption left for whoever merges the PR to rediscover. It does not add a
staging tier — that's a real infra decision (a second Cloud SQL instance, a
second Cloud Run service) for the user to make separately, not something this
command provisions on its own.

**Open the connection once**, as its own Bash call with `timeout: 600000`:

```bash
af-award-db proxy up      # needs gcloud auth and access to the rosterio project
```

It refuses if something else is already listening on 127.0.0.1:55433 (report that, do not start a second
proxy on top of it), starts the proxy the way `docs/deploy.md` does, and waits at most two minutes for
the port, printing READY or the end of the proxy's log. If it never opens, report that and stop.
`af-award-db proxy down` stops it when this step is finished.

**Then every call in this step that touches the database goes through `af-award-db prod`**, never
`local` and never a hand-built address. The proxy outlives the call but `DATABASE_URL` does not, and a
call without it falls back to the LOCAL database and reports on that. That is how production once came
to be reported as verified from local data. `af-award-db prod` loads `.env` first, reads the password
from the production secret, points the address at the proxy so nothing local can win, prints
`PRODUCTION step: database host is 127.0.0.1:55433`, and stops the call unless that is the host and the
proxy is listening. If it stops, nothing after it ran: fix the cause and re-run the call.

**Order is load-bearing: data first, image second.** A new column is ADDITIVE, so
the image already running tolerates it; the new image cannot run without it.
Reversed, the service raises `column ... does not exist` on every request between
the two steps.

1. **Apply the migrations, by hand, first.** Nothing applies them for you:
   `schema-load.sh` sees `instrument` and exits 0 with "Nothing to build", and
   `rules:load` only touches `rule_*` rows. Every capability approved at Step 4
   has a file in `db/migrations/` and this is where it lands.

   ```bash
   af-award-db prod -c 'for f in db/migrations/*.sql; do echo "-- $f"; apply_sql "$f"; done'
   ```

   Skipping this is the near-miss that produced the rule: five schema changes,
   three with no migration, a green suite locally, and a production database that
   would have failed on the first priced shift.

2. `npm run db:remote` — schema (skips, correctly), migrations, workbooks, award
   text, NES text, then every award's rules. This is a long script:
   `af-award-db prod -- af-run --kind build --limit 20 --log .autofeature/logs/db-remote.log -- npm run db:remote`,
   with `timeout: 600000` or `run_in_background: true` on the call and the log read afterwards, per
   `orchestrator/run-limits.md`. If it times out, report it and do not run it again blind.

   **Not `rules:load` alone.** `award-text.sql` replaces each rule's hand-typed
   `clause_text` with the award's own words out of `fwc_clause`, and `fwc_clause`
   is populated by `award:load`. A remote database that has never seen this award
   has no text for it, so `rules:load` on its own leaves every transcription
   unverified and `verify` reports a category it does not report locally.

   Each award's file deletes only its own instrument's rows (per
   `service-conventions.md`'s versioning doctrine), so this does not disturb any
   other award or any employer's `rate_override`/`declaration` data.
2. `npm run verify` — must be clean against the remote database, same as
   local. A pass locally is not evidence of a pass remotely; the workbooks or
   award text loaded there may not be what was tested against. Run it as
   `af-award-db prod -- npm run verify`.
3. `/autofeature:award-verify <CODE>` — re-run against the remote database.
   Not optional and not assumed-same-as-local: this is the same "don't trust,
   check" principle applied to the promotion boundary itself. Tell it, when you
   run it, that this is a PRODUCTION run: every database call it makes uses
   `af-award-db prod` (and `af-award-verify-rows <CODE> --prod`) in place of
   `local`, and its output must show the `PRODUCTION step` host line with
   `127.0.0.1:55433`. A run whose output
   shows any other host, or no host line, did not check production and does not
   count.
4. `npm run closure -- MA000004` (and any other previously-mapped award) —
   confirm nothing else regressed. The remote database may be on a different
   workbook release than local. Run each as `af-award-db prod -- npm run closure -- <AWARD>`.

5. **Deploy the image**, last, per `docs/deploy.md`. Wait for it with a counted
   loop of at most 10 minutes, not an open-ended one (`orchestrator/run-limits.md`
   section 2). Any capability from Step 4
   is engine code, and until this runs the deployed service is the previous one —
   reading new rows with old logic, which is exactly the direction that is safe
   and exactly why the order is this way round.

6. **Smoke-test the deployed service against the new award**, with payloads taken
   from `test/api.test.ts` rather than written from memory. Routes are `/v1/...`
   and the bodies are flat; a smoke test that 404s tells you nothing about the
   deploy. Price one shift on the new award and one on the award already in
   production — the second is the regression check that matters.

**Stop and present the remote verify + closure + award-verify results to the
user before this is called done.** Only after they confirm does this award
count as live. Record the promotion — who, when, which git commit — in
`.autofeature/awards/<CODE>-map.md`.
