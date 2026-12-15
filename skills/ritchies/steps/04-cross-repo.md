## Override — Step 4: Cross-Repo Detection (hard-wired, replaces the generic detector)

The Ritchies repos on this machine, with their branch and state, are already under "Where things stand" in the main file. Run the commands below only if that block is missing or out of date, and use the Repos folder setting in place of `$PARENT` when it has a value.

Do NOT run the generic `orchestrator/cross-repo-detect.md` — its suffix-stripping mis-links these repos. Instead resolve the Ritchies repos by fixed name under the current repo's parent dir:

```bash
CWD=$(pwd); PARENT=$(dirname "$CWD")
# Team App platform — the internal employee portal
API="$PARENT/ritchies-platform-api"
WEB="$PARENT/ritchies-platform-web"
IOS="$PARENT/ritchies-mobile"
AND="$PARENT/ritchies-android"
# Recruitment — a SEPARATE domain with its own database (see below)
RECRUIT_API="$PARENT/ritchies-recruitment-api"
CAREERS="$PARENT/ritchies-careers-web"
for r in "$API" "$WEB" "$IOS" "$AND" "$RECRUIT_API" "$CAREERS"; do
  [ -d "$r/.git" ] && echo "found: $r" || echo "MISSING: $r"
done
```
These variables last only for this one call. Note the printed paths and use the literal repo paths afterwards; any later call that needs `$API`, `$WEB` and the rest sets them again at its top.

If a repo the feature needs is missing, tell the user which and ask whether to proceed with the ones present. This is always a **cross-repo** run (contract broker is active), even when only one client is chosen — an API is always in scope.

### Which API owns the feature — decide this BEFORE any architect is spawned

**There are two APIs and two databases, and putting a feature in the wrong one is not a refactor.** The recruitment domain deliberately does not live in `ritchies-platform-api`: its records are shared with an internet-facing public app, and splitting them across two databases would need a sync on the most sensitive data in the business.

| The feature is about | API repo | Front end |
|---|---|---|
| Announcements, chat, tasks, calendar, forms, company links, dashboards, settings, auth, RBAC | `ritchies-platform-api` | `ritchies-platform-web` + `ritchies-mobile` + `ritchies-android` |
| Vacancies, applicants, candidates, talent pool, expressions of interest, interviews, offers, recruitment packages, letters of offer, careers site, applicant portal | `ritchies-recruitment-api` | `ritchies-careers-web` (public) and/or the Recruitment module in `ritchies-platform-web` |

**Recruitment is web-only.** It has no iOS or Android surface and must not grow one without an explicit decision — that breaks the platform's usual four-repo parity rule on purpose, and a PR should say so plainly rather than leave it reading as an oversight.

`ritchies-recruitment-api` has **two Express entry points over one database** (`src/publicApp.ts` and `src/internalApp.ts`, deployed as two App Services). An architect working there must be told which surface a route belongs on:
- **public** — anonymous visitors and applicant accounts. Never staff auth.
- **internal** — Ritchies team members only, behind `recruitment.view` at minimum.

`src/__tests__/surfaces.test.ts` holds that boundary; a route mounted on the wrong app fails there. Read that repo's `README.md` before designing anything in it — in particular, the platform's JWT signing secret deliberately never comes into it, and staff tokens are resolved by forwarding the caller's bearer to the platform.

A recruitment feature that also needs a new capability key, a dashboard tile, or catalogue reference data touches `ritchies-platform-api` **as well** — the capability catalog and the four-pillar resolver stay there and are never duplicated. `npm run catalog:sync` must then run per environment.
