## Injection 1: Step 2 Extension — Platform Detection

After the standard Step 2 context gathering completes (after `HAS_E2E` is recorded in the Feature Brief), also run:

### Netlify Detection

```bash
# Check for Netlify config files
cat netlify.toml 2>/dev/null
ls _redirects public/_redirects 2>/dev/null
cat package.json 2>/dev/null | grep -i netlify
```

Match this repo to a Netlify project. The connector no longer returns a project's repository, so
match on what it does return:
- If `.netlify/state.json` exists, its `siteId` is the project. Read it with
  `mcp__netlify__netlify-project-services-reader` (`operation: "get-project"`, `params: { siteId }`).
- Otherwise call the same tool with `operation: "get-projects"` and
  `params: { projectNameSearchValue: "<repo name, or the name the repo's notes give>" }`, and compare each
  result's `name` and `urls.primarySiteUrl` with the repo name and any site URL in `netlify.toml`,
  the README or CLAUDE.md.
- One clear match: record it. Several or none: ask which project (CHECKPOINT) or record
  `HAS_NETLIFY=false` and say why (AUTOMATED). Never guess between two.
- If match found: record `HAS_NETLIFY=true`, `NETLIFY_SITE_ID` (the result's `id`), `NETLIFY_SITE_NAME` (its `name`)

### Railway Detection

```bash
# Check for Railway config files
ls railway.json railway.toml .railway/ 2>/dev/null
cat railway.json 2>/dev/null
```

Then use the Railway MCP to match this repo to a service:
- Call `mcp__railway__list_projects` to list available Railway projects
- Match by project name, service name, or connected repo against the current repo name
- If match found: record `HAS_RAILWAY=true`, `RAILWAY_PROJECT_ID`, `RAILWAY_SERVICE_NAME`

### Record in Feature Brief

Append to the `## Context` section:

```
HAS_NETLIFY = true | false
NETLIFY_SITE_ID = [id or "n/a"]
NETLIFY_SITE_NAME = [name or "n/a"]
HAS_RAILWAY = true | false
RAILWAY_PROJECT_ID = [id or "n/a"]
RAILWAY_SERVICE_NAME = [name or "n/a"]
```

**If neither Netlify nor Railway detected:**
> ⚠️ No Netlify site or Railway service matched this repo. Step 10.6 will be skipped — this run will behave identically to standard `/autofeature`.
Continue normally.
