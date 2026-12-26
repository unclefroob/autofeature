---
name: seo
description: |
  SEO audit and implementation for React/Vite/Netlify projects.
  Audit mode (default): scans codebase + live site, scores against a React/Vite/Netlify SEO checklist, produces prioritised findings.
  Fix mode: implements chosen SEO improvements through the autofeature pipeline using the SEO architect specialist.
  Use it for prerendering, meta tags, sitemap, Netlify config or JSON-LD.
argument-hint: "[url: <site URL> | fix: <description>]"
model: sonnet
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Grep
  - Glob
  - AskUserQuestion
  - WebSearch
  - WebFetch
  - Agent
  - Skill
  - TaskCreate
  - TaskUpdate
  - mcp__netlify__netlify-project-services-reader
  - mcp__netlify__netlify-deploy-services-reader
  - mcp__trello__add_card_to_list
  - mcp__trello__addCard
  - mcp__trello__get_lists
  - mcp__trello__getLists
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the user asks for it (`model: fable`, plain words such as "use fable", or `agents-model: fable` in their owner file). If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# AutoFeature SEO — Audit and Fix

## Plugin files

The plugin's files are in `${CLAUDE_PLUGIN_ROOT}`. That path is filled in when this command loads, so
nothing has to be run to find it. A file read from that folder may still call it `$AUTOFEATURE_HOME`, or
show an unfilled `CLAUDE_PLUGIN_ROOT` placeholder. Both mean the path above. Neither is a shell
variable, so write the path out in any shell command that needs it.

This command's step files are in `${CLAUDE_SKILL_DIR}/steps/`.

## Where things stand

Collected as this command loaded, for the folder it was started in. If the target repo is a
different folder, or something has changed since, run `af-context build <folder>` again and trust
that instead.

```!
af-context build 2>/dev/null || echo "(af-context did not run. Collect these facts in the first step.)"
```

## Step 1: Parse Arguments and Select Mode

Arguments = everything after `/autofeature:seo` in the user's message.

**Mode detection:**
- Contains `fix:` → **FIX MODE** — extract the fix description after `fix:` as `FIX_REQUEST`
- Contains `url:` → extract URL as `SITE_URL`, proceed to **AUDIT MODE**
- Empty or contains `audit` → **AUDIT MODE**

## Steps

Read a step's file when that step starts, not before, and follow it to its end before opening the
next. After the conversation has been summarised, re-read the file for the step you are on before
doing anything else.

**`--steps`.** If the arguments are exactly `--steps`, print the table below and stop. Read nothing
else and run nothing.

| Step | What it does | File |
|------|--------------|------|
| 1 | Parse arguments and select mode | (this file) |
| 2 | Project detection: React check, Netlify site match | `steps/02-project-detection.md` |
| 3 | Audit mode: codebase scan, live site analysis, merged report, next steps, Trello card. Writes a report; **Fix mode follows only if chosen.** | `steps/mode-audit.md`, read only in audit mode |
| 4 | Fix mode: runs the autofeature pipeline with SEO overrides. **Pushes and opens a pull request.** | `steps/mode-fix.md`, read only in fix mode |

## File Reference

### AutoFeature files
| File | Purpose |
|------|---------|
| `adapted/feature-seo-audit.md` | Codebase scan — checks source files for missing packages, broken config, semantic HTML issues |
| `agents/seo-architect.md` | React/Vite/Netlify SEO implementer — prerendering, meta tags, sitemap, Netlify config, structured data |

### claude-seo skills (live site analysis)
| Skill | When invoked | What it contributes |
|-------|-------------|---------------------|
| `claude-seo:seo-audit` | Audit mode with URL | Full crawl (500 pages), 15-specialist delegation, health score 0-100 |
| `claude-seo:seo-technical` | Audit mode with URL | JS rendering check, robots.txt, Core Web Vitals, AI crawler config |
| `claude-seo:seo-page` | Audit mode with URL | Deep homepage analysis — on-page elements, content quality, meta |
| `claude-seo:seo-schema` | Fix mode (schema work) | Detects + validates existing schema, generates correct JSON-LD templates |
| `claude-seo:seo-sitemap` | Fix mode (sitemap work) | Validates sitemap structure, generates missing pages list |
