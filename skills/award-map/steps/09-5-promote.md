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

**Rehearse all of it first, on a copy of production.** Take a read-only `pg_dump`
through the proxy, restore it into a local database, point `DATABASE_URL` at that,
and run steps 1 to 6 there with `af-award-db local`. Write down every count it prints. The real run
must print the same ones; if it does not, stop, because production's rows are not
the ones this was tested against. A local database built from the files cannot
show this: production has years of dated rows and the files have none.

Work from a clean checkout of the merged commit. The loader records the commit
and refuses uncommitted rule files (`LOAD_UNCOMMITTED`).

1. **A backup**: `af-award-db prod -- ./scripts/backup.sh`.

2. **The migrations**: `af-award-db prod -- npm run migrate`. Each is applied once
   and recorded. Skipping this is the near-miss that produced the rule: five
   schema changes, three with no migration, a green suite locally, and a
   production database that would have failed on the first priced shift.

3. **The award's own words**: `af-award-db prod -- npm run award:load`, with the
   text pinned in `data/raw/CHECKSUMS.txt`. Production has never held this award's
   text, and without it no citation can be checked. It replaces the text of **every**
   award that has a file in `data/raw`, so run it from a checkout whose `data/raw`
   holds this award's file and no other.

   **Not `npm run db:remote`.** That builds a new, empty database. It loads every
   award with `--initial`, which production refuses because it already has rules
   (`LOAD_NOT_INITIAL`).

4. **The rules.** This award has none there yet, so its first load is `--initial`:

   ```bash
   af-award-db prod -- npm run rules:load -- --award <CODE> --initial \
     --reason "<why, in plain words>" --by "<the person promoting>" --dry-run
   ```

   Read the dry run: rows opened, none closed. Then the same line without
   `--dry-run`. An award that already has rules there (after `award-close`, or a
   fix to a shared clause on another award) is a dated load instead: `--from
   <today, or the day after its last load if that is later>`, dry run first,
   every row in the output accounted for. A fix takes effect the day it is
   released; do not ask anybody to pick a date for one.

5. **Are the rules in force the ones that were tested?**

   ```bash
   af-award-db prod -- npm run rules:same -- --other <the tested local database> --award <CODE>
   ```

   It must answer `SAME`, for this award and for each other award loaded in this
   release. This is what makes the local verification and audit true of
   production. They do not have to be run again there, and `closure` alone cannot
   say so: its fingerprint includes each row's dates, so it reads `STALE` after
   a dated load whatever the rows say. After `SAME`, where `closure` says stale,
   record the run against production with `npm run verified -- <CODE> ...
   --no-manifest`, saying in `--note` that `rules:same` answered `SAME`.

6. **Verify and closure, there**: `af-award-db prod -- npm run verify`, and
   `af-award-db prod -- npm run closure -- <AWARD>` for this award and every other
   mapped one. The others must read as they did before step 1.

7. **Deploy the image**, per `docs/deploy.md`, keeping every environment variable
   the running revision has. Read them first: a release-date variable of an
   earlier change must keep its value. Wait with a counted
   loop of at most 10 minutes, not an open-ended one (`orchestrator/run-limits.md`
   section 2). Any capability from Step 4
   is engine code, and until this runs the deployed service is the previous one —
   reading new rows with old logic, which is exactly the direction that is safe
   and exactly why the order is this way round. Note the revision it replaces; that
   is the way back.

8. **Smoke-test the deployed service against the new award**, with payloads taken
   from `test/api.test.ts` rather than written from memory. Routes are `/v1/...`
   and the bodies are flat; a smoke test that 404s tells you nothing about the
   deploy. Price one shift on the new award and one on each award already in
   production — the second is the regression check that matters. Then the app,
   then the manager, each checked the same way.

Merging and deploying each need the user's own yes. One is not the other, and a
yes to an earlier release is not a yes to this one.

**Stop and present the rehearsal's counts beside production's, and the remote
`rules:same`, verify and closure results, to the user before this is called done.**
Only after they confirm does this award count as live. Record the promotion — who, when, which git commit — in
`.autofeature/awards/<CODE>-map.md`.
