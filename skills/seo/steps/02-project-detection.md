## Step 2: Project Detection

```bash
# Confirm this is a React/Vite project
cat package.json 2>/dev/null | python3 -c "import sys,json; d=json.load(sys.stdin); deps={**d.get('dependencies',{}), **d.get('devDependencies',{})}; print('REACT' if 'react' in deps else 'NOT_REACT')"

# Get repo remote URL for Netlify site matching
git remote get-url origin 2>/dev/null
```

If not a React project: warn that this command is optimised for React/Vite/Netlify but will still attempt a generic audit.

**Netlify site detection:**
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

If matched: set `HAS_NETLIFY=true`, `NETLIFY_SITE_ID` (the result's `id`), `NETLIFY_SITE_URL` (its `urls.primarySiteUrl`).
If no `SITE_URL` was provided in args and `HAS_NETLIFY=true`: set `SITE_URL = NETLIFY_SITE_URL`.

The stack and repo facts are already under "Where things stand" in the main file. Run the commands above only if that block is missing or out of date.
