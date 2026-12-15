## Step 4 (FIX MODE): Implement SEO Improvements

Run the full autofeature pipeline (`${CLAUDE_PLUGIN_ROOT}/skills/autofeature/SKILL.md`) with:
Its step files are in `${CLAUDE_PLUGIN_ROOT}/skills/autofeature/steps/`. Read each as that step starts. An unfilled `CLAUDE_SKILL_DIR` placeholder in those files means that folder.

**Feature request:** `FIX_REQUEST` (from fix: arg or from audit selection) — append the
`[skip-product-review]` marker so the pre-build product review (Step 4.5) doesn't run a CEO/PM pass
on an SEO tweak.

**Additional context injected into Step 2 (Feature Interrogation):**
- SEO audit findings (if available at `SEO_AUDIT_PATH`) — include in Feature Brief under `## SEO Audit`
- Force `STACK = REACT` (SEO work is always frontend)
- Skip `mongo-data-modeler` and `express-mongo-architect` — SEO is frontend only

**Step 5 override (Technical Planning):**
When spawning the planner, add this line to its prompt: "This is an SEO improvement task. Read `${CLAUDE_PLUGIN_ROOT}/agents/seo-architect.md` for stack-specific patterns."

**Step 4a: Pre-implementation enrichment (before seo-architect runs)**

If the fix involves **structured data / schema**, generate correct JSON-LD templates first:
```
Skill({ skill: "claude-seo:seo-schema", args: SITE_URL or "" })
```
Save the output as `SEO_SCHEMA_CONTEXT`. Pass it to seo-architect so it implements correct, validated JSON-LD rather than guessing structure.

If the fix involves **sitemap issues**, get the current sitemap state first:
```
Skill({ skill: "claude-seo:seo-sitemap", args: SITE_URL or "" })
```
Save as `SEO_SITEMAP_CONTEXT`. Pass to seo-architect.

**Step 7 override (Implementation):**
Spawn `seo-architect` as the primary implementer. If `react-architect` is also needed (e.g., adding `<Helmet>` to many existing page components), spawn both in a **single parallel message**:

```
[single message]

Agent({
  run_in_background: false,
  description: "SEO implementation",
  subagent_type: "autofeature:seo-architect",
  model: "sonnet",   // architect impl — orchestrator/model-tiers.md
  prompt: "Mode: implement
  Follow ${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md for any test, build or server command.
  Feature Brief: [path]
  SEO Audit: [SEO_AUDIT_PATH or 'not available']
  Schema context: [SEO_SCHEMA_CONTEXT or 'not applicable']
  Sitemap context: [SEO_SITEMAP_CONTEXT or 'not applicable']
  Repo: [pwd]
  Issues to fix: [FIX_REQUEST]"
})

Agent({  ← only if component-level changes needed
  run_in_background: false,
  description: "React component SEO wiring",
  subagent_type: "autofeature:react-architect",
  model: "sonnet",   // architect impl — orchestrator/model-tiers.md
  prompt: "Mode: implement
  Job: Add <Helmet> blocks to the page components listed in the Feature Brief.
  Follow the pattern established by seo-architect in this same run.
  Feature Brief: [path]
  Repo: [pwd]"
})
```

**Step 9 addition (Pre-Ship Review):**
After the standard review passes, add one SEO-specific check:
- Verify that every new/modified page component includes a `<Helmet>` (or equivalent) block
- Verify `robots.txt` includes `Sitemap:` directive
- Verify `_redirects` SPA fallback rule is still the last rule (must not have been displaced)

**Step 10 addition (PR body):**
Append to the PR body:

```markdown
## SEO Changes
[List of fixes applied — one line per issue resolved]

## Before/After
- Code checklist: [N of 8 → expected] (live 0-100 health score only if a live audit was run)
- Issues resolved: [C critical, H high, M medium]

## Verify after deploy
- [ ] Fetch page source — confirm <title> and meta description are populated
- [ ] https://[site]/sitemap.xml resolves
- [ ] https://[site]/robots.txt includes Sitemap: directive
- [ ] Paste URL in Facebook Sharing Debugger — confirm og:image loads
- [ ] Run /autofeature:seo url: https://[site] — re-audit to confirm fixes
```
