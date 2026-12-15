## Step 2: Seed a tenant, from the award itself

```bash
cd shiftos-api && npm run seed:award -- --award <CODE>
```

Works for any mapped award, because it does not know anything about any of them.
It asks `GET /v1/instruments/<CODE>/employee-facts` — the compliance service's
own answer to "what must an employee record carry for this award to price them",
which is what the product already renders the Staff form from — and builds a
cohort covering what it names. Somebody at every classification, somebody on
every employment type, a junior at each year from 16 to 21, a shiftworker, and
one employee carrying every optional fact while the rest carry none, so both
sides of each flag are reachable.

MA000004 gives 18 staff on retail levels; MA000003 gives 14 on fast-food ones,
including its "in charge of 2 or more people" split. Neither award is mentioned
anywhere in the seeder. That is the point: a fixture written for one award is a
copy of that award that can go stale, and this asks the award instead.

It prints a JSON manifest to stdout — the sign-in, the locations, and every
staff member with the profile they satisfy. Keep it: Step 4 resolves each case's
`profile` against it rather than hunting the Staff page.

It **drops and rebuilds** the tenant each run, deliberately, so a run never
depends on the run before it. It must only ever run against the local 27019. Do the
check in the SAME Bash call as the seeder, because a `MONGODB_URI` set or read in
an earlier call is not there any more. Load the repo's `.env`, print the host only
(never the password), and stop unless it is local:

```bash
cd shiftos-api && set -a && { [ -f .env ] && . ./.env; } ; set +a
H=$(printf '%s' "$MONGODB_URI" | sed -E 's#^[a-z+]+://([^@/]*@)?([^/?]+).*#\2#')
echo "seeder database host: $H (expected localhost:27019 or 127.0.0.1:27019)"
case "$H" in localhost:27019|127.0.0.1:27019) ;; *) echo "STOP: not the local test database"; exit 1;; esac
npm run seed:award -- --award <CODE>
```

(The `npm run seed:award` line in the block above is the same command; this block replaces it. Run it with
`timeout: 600000` on the Bash call.)

No shifts are seeded. The roster is what the UI run is about to build, and a
pre-seeded one collides with it — leftover rosters fail generated cases on
consecutive-days and weekly-hours rules that have nothing to do with them.

### When the richer fixture is the better choice

For MA000004 specifically, `scripts/seed-supermarket.ts` is 650 lines written by
somebody who knew the award: deliberate pairs either side of a boundary, a
Melbourne Cup public holiday, real qualifications, a closed pay period. It is
better than the generic seeder for that award and does not replace it. Use it
when a case needs any of that; use `seed:award` when you need an award the
supermarket seed has never heard of, which is every award but one.
