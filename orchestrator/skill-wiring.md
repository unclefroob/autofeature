---
name: skill-wiring
purpose: When and how to invoke existing Claude Code skills inside autofeature
status: CUSTOM
---

# Skill Wiring

The autofeature pipeline invokes other installed skills at specific phases. This file documents which skill runs when and why.

## Skills used

| Skill | Phase | Mode | Purpose |
|-------|-------|------|---------|
| `Plan` (subagent) | Step 5a | always | Drafts the technical plan as text so the orchestrator's context stays clean (read-only: the orchestrator writes it into the brief) |
| `Explore` (subagent) | Step 2a | always | Owns context gathering (grep/glob/file scans) for the same reason |
| `frontend-design` (skill) | Step 7a | when UI is added | Generates polished, non-generic UI for new components |
| `security-review` (skill) | Step 9b | when scope hits security triggers | Real security audit beyond the inline checklist |
| `simplify` (skill) | Step 9d | after Step 9c fixes | Final pass for reuse, quality, and dead code |
| `autofeature:patterns` (command) | Steps 2a, 5b, 7b, 9b2 + ship (10a) | when `.autofeature/patterns.md` exists | Repo coding canon — specialists receive it (Canonical overrides sampling), review diff-checks against it, ship writes back new decisions |

Note: `Plan` and `Explore` are built-in subagent_types invoked via the `Agent` tool. `frontend-design`, `security-review`, `simplify` are user-invocable skills invoked via the `Skill` tool.

**Model tier:** every `Agent({...})` below carries a `model:` per `model-tiers.md` (active profile BALANCED — floor Sonnet, Opus via the Model Plan escalation rules). Skills and the orchestrator loop run on the session model, so run the command on Sonnet for the cheapest pass.

## Step 2a: Explore agent for context gathering

Replaces manual grep/glob in the orchestrator's main context.

```
Agent({
  description: "Autofeature context scan",
  subagent_type: "Explore",
  model: "sonnet",   // build context — orchestrator/model-tiers.md
  prompt: "Gather context for autofeature run on: [feature description].
    Find:
    - Relevant existing modules / files that touch this domain
    - Existing tests for that domain
    - The project's test command, lint command, and build command
    - The auth pattern (if the feature involves protected resources)
    - The data model file for the affected entity (if any)
    Return file paths only with one-line role descriptions. No code excerpts unless directly load-bearing."
})
```

## Step 5a: Plan subagent for technical planning

Replaces the orchestrator drafting the plan inline. The `Plan` agent is read-only: it cannot write
files or ask the user anything. It returns the plan and its open questions as text. The orchestrator
writes the plan into the Feature Brief under `## Implementation Plan` and puts the questions to the
user (CHECKPOINT) or answers them with the recommended answer (AUTOMATED).

```
Agent({
  description: "Autofeature technical plan",
  subagent_type: "Plan",
  model: "sonnet",   // cross-repo → "opus" (orchestrator/model-tiers.md)
  prompt: "Read the Feature Brief at .autofeature/designs/[slug]-[date].md.
    Read these methodology files:
    - $AUTOFEATURE_HOME/adapted/feature-plan.md
    Produce the Implementation Plan section with:
    - Step 0: Scope Challenge
    - Step 1: Architecture Review (stack-specific)
    - Step 2: Code Quality Review
    - Step 3: Unit Test Plan with shadow paths
    - Step 3b: Error & Rescue Map
    - Step 3c: Shadow Path Testing
    - Step 3d: Observability Checklist
    - Step 4: Performance Review
    You cannot write files or ask the user anything. Return the full Implementation Plan as text,
    then a 5-line summary of decisions made, then an 'Open questions' list (each with your
    recommended answer)."
})
```

## Step 7a: frontend-design skill for new UI

When the feature creates new components or pages (not just tweaks existing), invoke `frontend-design` BEFORE the implementation specialists wire up the data layer. This way the implementer has a real component shape to plug into, and the result avoids generic AI aesthetics.

```
Skill({
  skill: "frontend-design:frontend-design",
  args: "Generate the [component name] component for [feature description].
    It must: [list of requirements from Frontend Plan]
    Style system: [tailwind | styled-components | css-modules — match repo]
    Save to: [target path]"
})
```

Skip this for: pure data-display tweaks, admin-only screens where polish is not required, single-component edits.

## Step 9b: security-review skill

Invoke when ANY of these is true:
- Feature touches auth, sessions, tokens, refresh flow
- Feature accepts file uploads
- Feature renders user-supplied content as HTML or markdown
- Feature constructs database queries from request input
- Feature changes CORS, CSP, or other security headers
- Feature changes how secrets/env vars are loaded
- Feature deserializes data from external sources

```
Skill({
  skill: "security-review",
  args: ""  // skill operates on pending changes on current branch
})
```

Run it WHILE the inline review fan-out runs (Critical/Informational/Testing/Design/DX agents) and BEFORE applying fixes — so its findings are in the same triage queue.

## Step 9d: simplify skill (after fixes)

Run AFTER all review fixes have been applied. Final pass for:
- Code that could reuse an existing helper
- Dead branches / unused params introduced during the back-and-forth
- Over-abstraction — a helper added for a one-off use

```
Skill({
  skill: "simplify",
  args: ""
})
```

Skip in `micro` scope tier — overkill for tiny changes.

## Steps 2a / 5b / 7b / 9b2 / 10a: repo coding canon (autofeature:patterns)

`.autofeature/patterns.md` is the per-repo convention canon maintained by `/autofeature:patterns`
(census → establish → enforce; methodology in `adapted/feature-patterns-audit.md`). It exists to fix
the amplifier problem: "match the repo" makes specialists replicate whichever variant they sample,
which in a drifted repo is usually the deprecated majority. Three pipeline hooks, all keyed on
`PATTERNS_FILE` recorded during the Step 2a context scan:

1. **Step 2a (context):** the Explore scan returns `.autofeature/patterns.md` + its DRAFT/ACTIVE
   status as convention item #1.
2. **Steps 5b + 7b (design + implement):** every specialist spawn appends the line
   `Patterns file: [path] ([status]) — Canonical/Banned decisions override repo sampling; delegate
   to its canonical-helper registry; where silent, match the repo.`
3. **Step 9b2 (review):** run the diff conformance check alongside security-review, findings into the
   same triage queue (DRAFT canon → advisory/INFO):

```
Skill({ skill: "autofeature:patterns", args: "check" })
```

4. **Ship (Step 10a):** write-back — a run that made a new convention decision appends it to patterns.md in
   the same PR (additions only; changing an existing Canonical is flagged `⚖` in the PR body).

No patterns.md in the repo → all four hooks skip silently; optionally suggest running
`/autofeature:patterns` once at the end of the run. `establish` mode is never invoked from the
pipeline — canon decisions are User Sovereignty territory.

## Order of operations within Step 9

```
1. Spawn parallel review agents (Critical / Info / Testing / Design / DX)
2. While they run: invoke security-review skill (if scope triggers)
   + autofeature:patterns check (if .autofeature/patterns.md exists) — findings join the same queue
3. Collect all findings into Fix-First triage queue
4. AUTO-FIX what's mechanical
5. ASK user about judgment calls (batched — one AskUserQuestion call)
6. Apply approved fixes
7. Re-run test-runner agent
8. Invoke simplify skill (skip for micro tier)
9. Re-run test-runner one more time if simplify made changes
```

Steps 8 and 9 are limited rounds: review, fix, re-test is capped at 2 rounds and simplify at 1, counted in the checkpoint `## Limits` block. See `orchestrator/run-limits.md`; every brief to an agent that runs tests says "follow `orchestrator/run-limits.md`".

## Skills NOT invoked (intentionally)

- `init` — autofeature already produces a Feature Brief; don't also write CLAUDE.md
- `review` — autofeature has its own review fan-out; the standalone /review skill duplicates work
- `loop` / `schedule` — autofeature is a one-shot pipeline; no looping or scheduling
- `claude-api` — only invoke if the feature itself involves Anthropic API code, in which case the relevant architect agent reads it themselves

## Detection of skill availability

Some skills are plugin-installed and may not be present. Before invoking, the orchestrator should be tolerant:
- If `frontend-design` skill isn't available → fall back to react-architect / react-native-architect handling the UI design
- If `security-review` skill isn't available → fall back to the inline security checks in feature-review-checklist.md
- If `simplify` skill isn't available → fall back to a final inline pass against feature-review-checklist.md's "reuse" section
- If `autofeature:patterns` isn't available (partial install) → spawn the check inline per the "Check procedure" in `adapted/feature-patterns-audit.md`; the PATTERNS_FILE prompt line needs no skill at all
- `Plan` and `Explore` subagents are built-in, always available

The orchestrator can detect availability by checking the skills list in its system reminder (skills appear under "available-skills"). Don't try to invoke a skill not listed there.
