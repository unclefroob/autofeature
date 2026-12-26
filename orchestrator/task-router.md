---
name: task-router
purpose: Triage a free-form request to the right intent, target repo, command/skill/specialist and model tier — before anything assumes it is a feature build
status: CUSTOM
description: Read by /autofeature (Step 0.75) and /autofeature:do. Recognises what the Ardour plugin hands to developers before anything else. Classifies the request's INTENT (plan, design, build, fix, investigate, audit, test, review, award), resolves the TARGET (which repo and surface "the ios app" means), picks the ROUTE from a table of existing commands and specialists, and assigns a MODEL per orchestrator/model-tiers.md. Emits a Route Card, then dispatches. Investigate requests go to the read-only stack-surveyor agent rather than the build pipeline.
---

# Task Router

`/autofeature` was built for one kind of request: *build this*. Handed "have a look into the iOS app
and see how the styles are", the pipeline would ask automated-or-checkpoint, interrogate a feature
that does not exist, write a Feature Brief, and cut a branch for a question. The request needed a
read-only survey by someone who knows SwiftUI, on Sonnet, ending in a report.

This file decides, before any of that, **what kind of work the request is, where it lands, who does
it, and on which model**. It adds no methodology of its own — every route ends in a command,
methodology or agent that already exists.

---

## Step 0: Is it something Ardour wrote?

Ardour is the plugin the design and requirements team uses. Four of its files are written for a
developer, and each already says what kind of work it is. Check the request for one **before**
reading its verbs: "have a look at this handoff" is still a build request, and a developer check
is a survey however it is worded.

| The request names | Intent | Route |
|---|---|---|
| A handoff pack (`…/handoff`, `handoff/feature-brief.md`, "from the Ardour handoff at…") | `build` | As Step 3 picks for a build (`/autofeature:ritchies` for a Ritchies pack, else the `/autofeature` pipeline). Its Step 0.6 loads the pack. |
| A pack's `acceptance.md`, with a request to test | `test` | As Step 3 picks for a test, with the checks as the plan |
| `sizing-request.md` | `plan` | `/autofeature:scope` |
| `dev-check.md` | `investigate` | Specialist survey (3a), one per repository the message names, answering each statement. It ends with the answers: no fix is made or offered |

`${CLAUDE_PLUGIN_ROOT}/orchestrator/ardour-pack.md` section 1 has the full signals and how the file
is found. Sections 3 to 5 say how each of the last three is answered: pass the matching section's
rules to whatever the route starts. Steps 2 and 4 still apply (target and model). The card gets an
`**Input:**` line (Step 5).

A pack is read here only far enough to fill the card: client, feature, ready or draft, and the
repositories in `evidence.md` (they are the target). If the file can't be opened, classify from the
request's words and say so on the card.

---

## Step 1: Intent

Pick the **one** intent that best fits. Read the verb and the deliverable the user expects, not the
nouns — "look at the styles" and "restyle the app" share nouns and nothing else.

| Intent | The user expects back | Signals |
|--------|-----------------------|---------|
| `plan` | Thinking, written down. **No code, no branch** | think about, how could we, what would it take, plan, scope it, "don't build yet", ideas for, what else could |
| `design` | Screens to look at, before any code | wireframe, mock up, design me, show me what it would look like, rethink this screen |
| `build` | A PR with new behaviour | add, build, implement, create, support, let users…; a Trello card; an Ardour handoff pack (Step 0) |
| `fix` | A PR that corrects behaviour | broken, bug, crash, doesn't work, wrong, regression, error text |
| `investigate` | A **report** — how something is, today | have a look, see how, how does, what are, where is, explain, map out, understand, is there |
| `audit` | A report **against a standard**, ranked findings | audit, check against, is it consistent, what's wrong with, clean up (before any edits) |
| `test` | PASS/FAIL per flow on a running app | test, try it, drive, click through, does X still work on the simulator |
| `review` | An opinion — product, feature or market | is it worth, should we, gaps, fundable, market |
| `award` | Award-interpretation work in rosterio-compliance-service | modern award, MA0000xx code, clause, penalty rate, pay rules |

Rules:

- **"Think about X" is `plan`,** however much X sounds like a feature. The answer is a recommendation with the
  reasons, what it would take, and what is worth deciding. It ends there. "Build it", "do it" or "go" after
  that is the `build`, and the conversation is its brief.
- **The bare command** (`/autofeature:do` with nothing, "all", or "it") means everything just agreed or listed
  in this conversation, not the first item of it.
- **Report before edits.** A request that both asks what's there and hints at change ("look at the
  styles and tidy them up") is `investigate`/`audit` first, with the build offered as the follow-up.
  Surveying first is cheap; an unasked-for refactor is not.
- **Compound requests** ("check the styles, then build a dark mode") become an ordered chain of
  routes, each with its own card. Never merge them into one pipeline run.
- **Confidence.** Record `high` when one intent clearly fits, `low` when two fit about equally.
  Low confidence is a question to the user (Step 5), not a coin flip.

---

## Step 2: Target

Resolve **which repo** and **which surface** the request means. "The iOS app" is a platform, not a
path.

1. **Explicit path or repo name** in the request → use it.
2. **CWD is a repo matching the platform** → use it.
3. **Otherwise, scan siblings** — the CWD's parent, or `~/dev` when the CWD is not a repo — and
   classify each by what is in it, not by its name. The detection script does this in one call:

   ```bash
   af-detect --scan            # the folders beside this repo
   af-detect --scan ~/dev      # or a folder you name, when the CWD is not a repo
   ```

   It prints one line per folder that has a recognisable stack, such as `foo-ios: swift` or
   `foo-web: react`, under the same stack names this file uses.

   A React Native app also counts as "the iOS app" to a user; list it, marked `react-native`.

4. **Pick:**
   - Exactly one match → use it.
   - Several, and the conversation or CWD names a product (`ritchies`, `rosterio`, `shiftos`,
     `pathiq`) → the match with that prefix.
   - Several and nothing disambiguates → ask (Step 5), listing each candidate with its stack.
     Do not pick the most recently modified; that is how a survey runs on the wrong app.

A repo in the owner file's `repos:` folders counts as nearby: scan those as well.

Record `TARGET_REPO`, `STACK` (`swift` · `kotlin-compose` · `react-native` · `react` ·
`express-mongo`) and, when the request names one, `SURFACE` (styles, navigation, networking, a
named screen).

---

## Step 3: Route

First matching row wins. Every route is something that already exists — this table only chooses.

| Intent | Condition | Route |
|--------|-----------|-------|
| `plan` | sizing a build ("how big is", "scope it") | `/autofeature:scope`, then the plan in this conversation |
| `plan` | whether one feature is worth it | `/autofeature:feature-review` |
| `plan` | anything else | Answer in this conversation from the code and, for anything outside it, current sources. Writes nothing |
| `design` | any | Step 5a3 of the pipeline (`skills/autofeature/steps/05-planning.md`) on its own: make the designs, look them over, show them, stop. Writes only under `.autofeature/designs/` |
| `build` | Target is a `ritchies-*` repo, or the feature spans the Ritchies API and its clients | `/autofeature:ritchies` |
| `build` | Needs deploy verification against Railway/Netlify | `/autofeature:fullrun` |
| `build` · `fix` | anything else | `/autofeature` pipeline (Step 1 of the pipeline, `skills/autofeature/steps/01-mode.md`) |
| `fix` | Root cause unknown ("it crashes sometimes") | `adapted/feature-investigate.md` first, then `/autofeature` with the finding |
| `investigate` | Question about **coding conventions across the repo** ("how do we do errors / validation / logging") | `/autofeature:patterns` (audit) |
| `investigate` · `audit` | Backend API **shape** — layering, routes, controllers, services | `/autofeature:backend-api-skills audit` |
| `investigate` · `audit` | User-facing **copy / wording** | `/autofeature:copy` |
| `investigate` · `audit` | **SEO** | `/autofeature:seo` |
| `investigate` · `audit` | Whole-product **gaps or broken flows** | `/autofeature:review product` |
| `investigate` · `audit` | Anything else about one codebase — styles, theming, design system, navigation, state, networking, accessibility, performance, architecture | **Specialist survey** (Step 3a) |
| `test` | Ritchies iOS change | `/autofeature:ritchies-ios-test` |
| `test` | Web app that seeds its own fixtures | `/autofeature:ui-test` |
| `test` | anything else | `/autofeature:test` |
| `review` | one feature / whole product / market / scope | `/autofeature:review feature\|product\|market\|scope` |
| `award` | mapped already? → close / verify / audit / scenarios / ui / drift; not yet → map | the matching `/autofeature:award-*` (read each one's description; ask when two fit) |

### 3a. Specialist survey

For `investigate`/`audit` with no dedicated command. The survey is done by the registered agent
`autofeature:stack-surveyor`. Its tools are Read, Glob and Grep, so it is read-only by its tool list,
not by instruction. The specialist who would **build** in this stack is the one who knows what good
looks like in it, so the surveyor loads that stack's architect file for its standards. It reads the
file itself. Do not read an agent file into this conversation and do not paste one into a prompt.

| STACK | Standards the surveyor loads |
|-------|------------------------------|
| `swift` | swift-architect |
| `kotlin-compose` | kotlin-compose-architect |
| `react-native` | react-native-architect |
| `react` | react-architect |
| `express-mongo` | express-mongo-architect (+ mongo-data-modeler when the question is about the data) |

Several stacks in scope (e.g. "compare styles on iOS and Android") → one survey per stack, spawned in
parallel in one message, then a short comparison written by the orchestrator.

```
Agent({
  run_in_background: false,
  description: "Survey [SURFACE] in [repo name]",
  subagent_type: "autofeature:stack-surveyor",
  model: "[Step 4: sonnet, or opus for a high-risk survey]",
  prompt: "Repo: [TARGET_REPO]
  Stack: [STACK]
  Question (verbatim): [user request]
  Surface: [SURFACE or 'infer from the question']
  Patterns file: [path + status, or none]
  Conventions: [${CLAUDE_PLUGIN_ROOT}/ritchies/conventions.md — only for ritchies-* repos]
  [the matching surface checklist lines from below]"
})
```

The report format (answer, how it works today, consistency with counts, ranked findings, next steps,
under 1200 words, every claim citing a file) is in the agent's own instructions. Don't repeat it in
the prompt.

**Surface checklists** — add the matching lines to the prompt so the survey covers the obvious
ground rather than whatever it opened first:

- **styles / theming / design system** — where colours, type, spacing, radii, shadows are defined
  (tokens, `Color`/`Font` extensions, asset catalog, `MaterialTheme`, tailwind config, `StyleSheet`);
  hardcoded literals vs token use, with counts; dark-mode handling; Dynamic Type / font scaling;
  reusable components and view modifiers vs one-off styling; platform design language (Liquid Glass
  on iOS 26+, Material 3 on Android) adopted, partial or absent; parity with the sibling platform
  when one exists.
- **navigation** — the router/stack type, deep links, modal vs push rules, back-stack handling.
- **networking / data** — client layer, auth header injection, error mapping, retries/timeouts,
  caching.
- **state** — state container, observation style, where side effects live.
- **accessibility** — labels/identifiers, contrast, hit targets, font scaling, VoiceOver/TalkBack
  order.
- **performance** — list virtualisation, image loading, main-thread work, re-render/recompose churn.

---

## Step 4: Model

Take tiers from `orchestrator/model-tiers.md` (floor Sonnet, ceiling Opus unless the request says
`model: fable`) and apply these for routed work. **Every route gets a named model.** The card never
says "session model" or leaves the line blank.

| Route | Model | Why |
|-------|-------|-----|
| Specialist survey, one stack | `sonnet` | Code comprehension and enumeration — the base-tier workhorse |
| Specialist survey, parallel stacks | `sonnet` each; the comparison is written in the orchestrator loop | No extra agent for a paragraph |
| Survey whose findings will **decide** a high-risk change (auth, permissions, payments, award/pay calculations — E2 surfaces) | `opus` | Same judgement bar as E2 design work |
| Routed to a command (`/autofeature:*`) | `sonnet`, written on the card as "sonnet — the command's own tiers apply". Pass through any `model:` override | Every command reads model-tiers.md, and its agents name their own models. Sonnet is the base they start from |
| Routed to a Skill run in-conversation | `sonnet`, written as "sonnet — runs in this conversation" | A Skill can't take `model:`. It runs on the model in this command's header for this turn |
| A survey that fails its gate (no file citations, wrong repo, edited files) | failure escalation per model-tiers.md: retry on sonnet with the failure, then opus, then stop | |

A request-level override (`model: economy|balanced|quality|fable|opus|sonnet`) wins over this table,
exactly as in model-tiers.md. `fable` appears on a card only when the user asked for it, in the request, in plain words this
session, or in the owner file. The model of the session the command was launched from never changes the card.

---

## Step 5: Route Card, confirm, dispatch

Emit before dispatching:

```markdown
## Route
**Intent:** investigate (high)
**Target:** ~/dev/ritchies-mobile — swift · surface: styles
**Route:** Specialist survey — autofeature:stack-surveyor (swift-architect standards), read-only
**Model:** sonnet — single-stack survey (base tier)
**Writes:** none — report only
**Next:** offered after the report (e.g. a `/autofeature` run to converge on the tokens)
```

When Step 0 matched, add an `**Input:**` line under **Intent**, naming the Ardour output and what
was read from it:

```markdown
**Input:** Ardour handoff — acme / saved-filters · draft (3 questions open)
**Input:** Ardour developer check — acme / log-out-label · 9 statements
**Input:** Ardour sizing request — acme / saved-filters · 6 rows, in days
**Input:** Ardour handoff — named in the request, file not opened
```

The **Writes** line starts with the word `none` when nothing will be changed, otherwise it names what is
written. The **Model** line always starts with a model name (`sonnet` or `opus`, or `fable` when the user
asked for it), then the reason. The **Route** line names the command, agent or methodology file the
way the Step 3 table writes it (`adapted/feature-investigate.md`, not "investigate first"), so the
reader can open it.

**Ask** (one AskUserQuestion, all open points batched) when any of:
- intent confidence is `low`;
- the target is ambiguous (Step 2.4);
- the route **writes** and the request did not clearly ask for a change — e.g. it came in as a
  question but matched `build`.

Otherwise dispatch without asking. A read-only route with high confidence and a single target should
never stop for confirmation — the survey is cheaper than the question.

**Dispatch:**
- Command route → start the command with the Skill tool,
  `Skill({ skill: "autofeature:<name>", args: <the remaining request> })`, the same way `review`
  dispatches. That loads the command's own file with its arguments and facts filled in. Don't
  reimplement it. Only if the Skill tool is not available in this session, read
  `$AUTOFEATURE_HOME/skills/<name>/SKILL.md` and follow it with the remaining request as its
  arguments.
- **Say whether a fix is wanted.** An audit command goes on to fix what it finds when the request or the
  owner file says so (`orchestrator/decisions.md` section 3). When the user's own words were a question or
  asked for a look, add `report only` to its arguments.
- **Five commands only the user can start:** `/autofeature:award-map`, `/autofeature:award-close`,
  `/autofeature:award-drift`, `/autofeature:fullrun` and `/autofeature:ritchies`. They push, merge
  or reach production, so the Skill tool refuses them. When the route is one of these, print the
  Route Card, then the exact line to type (`/autofeature:<name> <the remaining request>`) on its
  own line, and stop. Do not read the command's file and do not carry out its steps another way.
- `build`/`fix` via `/autofeature` → when this router was read by the pipeline's own Step 0.75,
  continue at Step 1 of the pipeline (`skills/autofeature/steps/01-mode.md`) with `FEATURE_REQUEST`
  unchanged. When it was read by `/autofeature:do`, start the pipeline as `do` Step 3 says.
- Specialist survey → spawn `autofeature:stack-surveyor` per 3a with `model:` from Step 4. Present the agent's report as returned,
  after checking it cited files and edited nothing (`git -C "$TARGET_REPO" status --porcelain` is
  unchanged from before the spawn). Save it to `$TARGET_REPO/.autofeature/surveys/[slug]-[date].md`
  only if `.autofeature/` already exists there; don't create the directory in someone's app repo for a
  question.

**After a report**, `orchestrator/decisions.md` section 3 decides. A question that has been answered stops there,
with at most one line saying how to have it fixed. Otherwise offer the suggested next steps with `AskUserQuestion` (each option a
ready-to-run prompt, plus "Nothing for now"). Picking one re-enters this router with that prompt, so
it's triaged like any other request.
