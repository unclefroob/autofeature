# AutoFeature

Build a complete feature end-to-end from a single prompt.

**Pipeline:** interrogate → scope → product-review → plan → branch → implement → test → drive the real app → review → pull request → release, on one yes

**Supports:** Node.js, React, React Native, Swift, Kotlin

---

## Install

### As a plugin (recommended)

The commands read `adapted/`, `agents/`, and `orchestrator/` at runtime. These **ship with the
plugin**, and each command is handed the plugin's folder when it loads. No path setup:

```
/plugin marketplace add unclefroob/autofeature
/plugin install autofeature@autofeature
```

### From a clone

To run a working copy (for example while changing the plugin), start a session with the clone
loaded as the plugin:

```bash
git clone https://github.com/unclefroob/autofeature ~/dev/autofeature
claude --plugin-dir ~/dev/autofeature
```

> Don't copy a command's folder into `~/.claude/skills/` by itself. It reads the methodology, agent and
> orchestrator files from the plugin's folder at runtime, and only a loaded plugin is told where that is.

---

## Usage

```
/autofeature add user profile photo upload
/autofeature checkpoint: add OAuth login with Google
/autofeature automated: add rate limiting to the API
```

Or just:
```
/autofeature add push notifications for new messages
```
If no mode is specified, Claude will ask.

### Not every task is a build

Requests are triaged before the pipeline starts (`orchestrator/task-router.md`), so you can hand
`/autofeature` a question as well as a feature:

```
/autofeature have a look into the iOS app and see how the styles are
/autofeature:do route-only compare navigation on iOS and Android
```

The router works out the **intent** (build, fix, investigate, audit, test, review, award), the
**target** repo ("the iOS app" is found by project signature, and you're asked if two match), the
**route** and the **model**. For the first example, the route is a read-only survey by
`swift-architect` on Sonnet: a report with file:line citations, counts of token vs hardcoded styles,
and ranked findings. You then get follow-up `/autofeature` prompts to choose from. Audits with their
own command (copy, SEO, API shape, conventions), live tests, reviews and award work go to that
command. Only builds and fixes enter the pipeline. `/autofeature:do` is the same triage under its
own name. Add `route-only` to see the decision without running anything.

### Starting from an Ardour handoff

Ardour is the plugin a design and requirements team works in. It writes no code. When a feature is
agreed it writes a handoff pack, and the pack's README ends with the line to run:

```
/autofeature checkpoint: build settings from the Ardour handoff at ardour/clients/acme/features/settings/handoff/feature-brief.md
```

Leave out `checkpoint:` to run in your usual mode. The pipeline loads the pack instead of
interviewing you (`orchestrator/ardour-pack.md`):

- The pack's brief, screen list, pictures, checks and decisions become the Feature Brief and Flow
  Map. The six interrogation questions are not asked, and nothing under "Decisions already made"
  is asked again by any step.
- Of a **draft** pack only the settled part is built. An automated run lists the open questions and
  carries on, a checkpoint run asks first. It never guesses the client's answer.
- The pack's pictures count as the approved design, and its checks are walked in the real app.
  The one question before merging or deploying is still asked, whatever the pack says.
- A pack that finds the app already does it stops before any branch is made.
- Each repository is compared with the commit Ardour read. Code that has moved is re-checked
  before it is planned on, and facts no developer has checked are checked against the code.
- The pull request and the test manifest keep Ardour's AC numbers, and the run ends with a short
  note for the Ardour team: what was built, what was left out and why, and any fact found wrong.

Three more of Ardour's files are understood, wherever they are named:

| Hand it | It does |
|---|---|
| `/autofeature:scope <path to sizing-request.md>` | Sizes each row in the unit asked, with the risks, for a developer to confirm |
| `/autofeature:do <path to dev-check.md>` | Checks each statement about the app against the code: right, wrong (and what's true) or not sure |
| `/autofeature:test <path to handoff/acceptance.md>` | Drives the checks on the running app and reports by AC number |

Ardour's folder is only ever read. Set **Ardour workspace** in `/plugin configure autofeature` so
a path written the way Ardour writes it is found without asking.

---

## Modes

| Mode | Behavior |
|------|----------|
| **Automated** | Runs straight through. Makes all decisions using the 6 decision principles. Produces a PR. You review at the end. |
| **Checkpoint** | Pauses after each phase for your approval: feature spec → implementation plan → code → ship. |

---

## Say it once

Two small files carry facts from one run to the next. The commands read them as they load.

- **`~/.autofeature/owner.md`** is yours and stays on your machine: how far to go without asking, what to do
  after an audit, which model, which Claude session builds iOS, words you never want to see on a screen.
- **`<repo>/.autofeature/project.md`** belongs to the repo and is committed: scheme and simulator, addresses,
  how it deploys, where the ticket goes, lessons. The run adds to it as it learns.

A good start for the first one:

```markdown
# Owner

- mode: automated
- after-audit: fix
- designs: first

## Rules
- Never delete files. Move them aside.
```

Every key is described in [orchestrator/project-file.md](orchestrator/project-file.md).

**What is always asked.** Merging, deploying and uploading to a store are asked about once, in one question
that says what a yes will do, and that yes covers all of it. Spending money, deleting things the run did
not make and touching production data are asked about too. The rest is decided and listed for you
([orchestrator/decisions.md](orchestrator/decisions.md)).

---

## What It Does

### Phase 1: Feature Interrogation
Reads the codebase, detects the tech stack, asks 6 focused questions (or answers them itself in automated mode). Produces a Feature Brief saved to `.autofeature/designs/`.

### Phase 1.5: Product Review (pre-build)
A CEO / PM / flow-walker pass over the product *before* any code is written. A multi-agent [Workflow](https://docs.claude.com/en/docs/claude-code) maps the product surface, fans out three product lenses in parallel, adversarially verifies any "broken flow" claim against the real code, and folds the resulting gaps into the plan. Skipped for `micro` changes. Also available standalone as `/autofeature:product-review`.

### Phase 2: Technical Planning
Engineering review of the planned approach. Checks architecture, code quality, unit test coverage, and performance. Produces an Implementation Plan.

### Phase 3: Branch Creation
Creates a `feature/[slug]` branch with an auto-generated name derived from the feature description.

### Phase 4: Implementation
Builds the feature following the plan. Reads existing conventions from CLAUDE.md and existing files. Writes clean, testable code.

### Phase 5: Unit Tests
Writes unit tests for all new code: happy paths, edge cases, error paths. Runs tests and fixes failures before proceeding.

### Phase 6: Pre-Ship Review
Reviews the diff for security issues, race conditions, type safety, and completeness gaps. Applies fixes automatically where possible.

### Phase 5.5: Drive the real app
Starts the app and walks every flow the feature touches as each kind of user, compares the screens with the
approved design, fixes what it finds and goes round again until a round is clean (3 at most).

### Phase 7: Ship
Merges the base branch in, runs final tests, creates bisectable commits, pushes, and opens a PR.

### Phase 7.5: Test Manifest
Documents *exactly what was built* as a structured, re-runnable acceptance spec at
`.autofeature/tests/[slug]-[date].md` — surfaces built (routes/endpoints/screens), acceptance flows
(golden + error paths), setup, and what's out of scope. This is the precise hand-off from building to
testing, and the plan spine for `/autofeature:test`. Skipped for `micro` changes.

### Phase 8: Release, on one yes
Says whether it is ready, what was not tested, and what a yes will do for this product (merge, deploy,
check it is live, upload, move the card). One yes covers all of it. A no leaves the pull request open.

---

## Testing a running build — `/autofeature:test`

Acceptance-test the **live app** by driving it like a user — the complement to the headless unit
suite. It **builds its own test plan by reviewing what was built** (the Test Manifest above when
present, plus the code and the running surface — you don't hand it a plan), logs in with a URL +
credentials you give, walks the flows, and reports per-flow **PASS / FAIL / BLOCKED** with screenshots
and console/network errors.

- **Web** → drives a real browser (Claude-in-Chrome MCP)
- **iOS** → boots a simulator and drives it (ios-simulator skill + computer-use)
- **Android** → boots an emulator and drives it (adb + computer-use)

```
/autofeature:test url: https://app.com creds: user@x.com/secret   # whole product, web
/autofeature:test branch                                          # only what changed on this branch
/autofeature:test ios                                             # this repo's app in the iOS simulator
/autofeature:test manifest: .autofeature/tests/<slug>-<date>.md   # exactly the documented flows
```

Credentials are never logged, written to the report, or committed. Failures can be handed straight to
`/autofeature` to fix — this command only reports, it never edits app code.

### Logging in, when the browser won't type a password

Claude in Chrome refuses password fields. That is deliberate and it isn't negotiable, so a test whose
login step fills `#password` no longer gets past flow one — everything behind it reports BLOCKED.

`adapted/browser-session.md` replaces that step for every browser-driven command. The fix isn't to
defeat the refusal, it's to stop needing it: a session is a cookie or a token, and typing a password
is the slowest and most privileged way to get one. So the password never enters the browser's input
path at all. Where a fixture credential has to be exchanged, it goes over HTTP — from the shell, or a
same-origin `fetch` the page itself makes, which lands an httpOnly `Set-Cookie` in the real jar.

Six rungs, highest the app supports:

| | Rung | When |
|---|------|------|
| **0** | The seeder emits sessions with the fixtures | You seed your own test data — retires the rest |
| **1** | A dev-only `/__test/login` endpoint, 404-guarded | You control the API. The Playwright answer |
| **2** | Same-origin `fetch` login from the page | httpOnly cookies JS can't write |
| **3** | Token injected at the frontend's real storage key | The API returns a token |
| **4** | Storage-state replay, captured once per role | Auth is expensive or rate-limited |
| **5** | The human's own session — reuse it, or pause and ask | SSO, MFA, **and any real credential** |

Guarded on both ends. It refuses to run against production, against anything but fixture accounts, or
against a real person's password — those are rung 5, always. And it verifies twice before driving:
the API must name the user you intended *and* the DOM must show a marker that can't render
anonymously. A session that quietly didn't take is the expensive failure — every flow then fails for
the same wrong reason, which reads exactly like a catastrophically broken product.

## Driving the browser directly — `/autofeature:ui-test`

Web only, seeded-fixture-first. Same session ladder, none of the simulator machinery.

```
/autofeature:ui-test url: http://localhost:5173                    # detect roles, drive everything
/autofeature:ui-test url: http://localhost:5173 roles: manager,employee
/autofeature:ui-test branch                                        # only what changed
/autofeature:ui-test seed                                          # re-seed fixtures first
```

It seeds the users, mints a session per role, walks each role's flows as that role, and keeps one
flow that opens the real login screen and reports it BLOCKED — so "we never test login" can't hide
inside a green run.

---

## Shaping a backend — `/autofeature:backend-api-skills`

One command for the shape of a backend API, rather than only for features that go into one.

```
/autofeature:backend-api-skills                    # audit, then fix or ask (see "Say it once")
/autofeature:backend-api-skills audit              # report only, writes nothing
/autofeature:backend-api-skills create             # greenfield skeleton
/autofeature:backend-api-skills create invoices    # one correctly-shaped domain slice
/autofeature:backend-api-skills fix all            # behaviour-preserving refactor
```

The standard it enforces is `route → controller → service → model`, and its Iron Law is that
**business logic lives in a layer that does not know HTTP exists** — the compliance test being
whether every business rule can be exercised by a unit test that never builds a request. Around
that sit the layer contracts (explicit MAY / MUST NOT per layer), reuse-before-extract, the split
between route-level guards and resource-scoped authorization, and a two-tier test contract that
puts most coverage in fast service tests.

**It detects the stack rather than assuming one.** Express+Mongoose is the reference
implementation, but it reads the repo's actual framework, ORM, validator and test runner and maps
the four layers onto them — so the audit's tells are `prisma.` on a Prisma repo and
`getRepository(` on TypeORM, and ambiguous detection stops the run instead of guessing.

`fix` mode is gated on **identical-green**: the pre-existing route suite is the behaviour contract,
so every one of those tests must pass *unchanged* and the count must match. New service unit tests
add to the total; a pre-existing test that had to be edited means behaviour changed, and the fix
gets reverted rather than the test rewritten. No green baseline, no refactor.

`/autofeature:api-standards` still works — it is now a thin alias that forwards here with the
Ritchies profile pre-selected.

---

## Mapping an award — `/autofeature:award-map`

Maps one Australian modern award into `rosterio-compliance-service` so it can be priced and
roster-checked, with every rule citing a clause and mechanically checkable against the award's own
words.

```
/autofeature:award-map MA000003
/autofeature:award-map MA000009 mode:automated
/autofeature:award-map MA000003 resume
```

It is **enumeration-first**, and the ordering is the whole point. Mapping MA000004 took 95 commits
because the axes along which gaps could hide were discovered one at a time, while the modelling was in
flight — a clause marked `partial` hid the late-trading span, and a clause marked `modelled` hid time
off instead of overtime pay. A word cannot bound a list; a count can.

So this command transcribes the clause list and per-clause sub-clause counts from the Commission's
consolidated PDF **first**, triages every clause against the closed rule vocabulary **second**, and
runs the eight closure axes **before** authoring anything. Their first run reports almost
everything open, and that output is half the work list — a denominator fixed before anyone reads the award
for rules, which every later file burns down. The other half is `af-award-compare`: what the awards
already mapped have that this one does not, clause by clause and word by word.

Done is a table of eight checks, not an opinion and not an agent's answer to "are there gaps?", which is
the question that used to have a new answer every time it was asked: every clause read and every rate
reachable (`closure`); every rule re-derived from its clause (`award-verify`); every clause traced to what
implements it (`award-clause-audit`); whole situations priced and judged blind (`award-scenarios`);
nothing the other awards have left unexplained (`af-award-compare`); every input the engine reads entered
on a screen somebody has seen working; no test failing that did not fail before; and every other award
answering exactly as it did.

**Closure alone proves coverage, not correctness.** It proves a clause was read and a rule is reachable —
it cannot prove a rule's day, time, priority or threshold says what the clause it cites actually says. A
transposed day passes every closure check cleanly. That gap is closed by a separate step,
`/autofeature:award-verify`, run automatically as Step 7.5: two agents independently re-derive each
predicate-bearing row from its clause text alone, blind to what shipped and to each other, and a third
argues the shipped row is wrong only where they disagree. It's re-runnable on its own too, scoped to
just the clauses a wage review or an award variation touched:

```
/autofeature:award-verify MA000003
/autofeature:award-verify MA000003 clauses: 15,15A
```

On a whole award the row check and the scenario check run batched: a few blind readers each read a
file of clause texts or situations, and one skeptic, with the code open, rules on every disagreement:
a real fault (and who it underpays), a recorded customer choice, an internal field, or a reader error.
On Hospitality's 149 checked rows that was 9 agents instead of about 150, with the same findings. Every workflow is
started from a run file (`af-award-run-file`) holding its inputs, kept per run.

A `high`-confidence finding blocks. This raises confidence — it doesn't retire the risk, since
independent agents can still share a blind spot on an unusual clause, which is why the pipeline's third
hard checkpoint is a human reading the review pack before anything ships, not the closure run on its own.

**Neither closure nor verification is a subscription.** Both are point-in-time. If the FWC varies an
award after mapping, nothing here notices on its own. `/autofeature:award-drift` is the manual check:
re-fetches the award's text, diffs it clause-by-clause against what's stored, names exactly which rows
are affected, and flags when the pay database itself may need a fresh workbook — the text diff can't
see that side, since the workbooks have no fetch script at all. Run it when you have reason to suspect a
variation landed — it's meant to be triggered, not scheduled.

```
/autofeature:award-drift MA000003
```

When something has moved, **re-authoring never deletes the superseded row.** Every rule already carries
`operative_from`/`operative_to`, and the engine already resolves shifts against them, so a shift dated
before the variation is supposed to keep pricing against the old reading. The fix closes the old row's
window and adds a new one, both living in the same source file — a blind delete-and-reinsert would
silently break every historical or backpay calculation touching that clause.

**Merging the PR is not going live.** There's one deployed database, not a staging and a production
one, so the first time an award's rules load remotely, it's directly into what prices real shifts.
Promotion is its own gated step: rehearse the whole thing on a copy of production, load the same way
there, and prove with `rules:same` that the rules in force are the ones that were tested. Only after the
user confirms those results is the award considered live.

Four checkpoints stop the run even in `mode:automated` — the transcription, the triage, the sign-off
before shipping, and promotion itself — because they're the steps carrying judgement, deciding whether
the mapping is fit to be relied on, or crossing into something real customers price shifts against.
Reads `awards/gap-axes.md`, `awards/rule-tables.md`, `awards/service-conventions.md` and
`awards/verify-workflow.md`.

---

## File Structure

```
autofeature/
├── .claude-plugin/                ← plugin.json and marketplace.json (name, version)
├── skills/                        ← the slash commands (one folder each: SKILL.md plus steps/)
├── bin/                           ← scripts the commands run by name
├── workflow-scripts/              ← saved multi-agent workflows the commands start by path
├── adapted/                       ← methodology the commands read, step by step (edit these)
├── agents/                        ← the specialist agents (one file each)
├── orchestrator/                  ← shared rules: router, scope gate, model tiers, run limits
├── awards/                        ← award-mapping reference and workflow scripts
├── backend/                       ← the portable backend API standard
├── ritchies/                      ← Ritchies platform conventions, design ingest and design fit
├── docs/                          ← notes for people (agent roster)
├── evals/                         ← checks: router cases and the five stuck fixtures
├── source/                        ← original gstack extracts (do not edit)
├── MANIFEST.md                    ← every file, what it is and where it came from
└── README.md                      ← this file
```

`MANIFEST.md` lists every file. The limits that stop a run hanging or going round in circles are in
`orchestrator/run-limits.md`.

**Rule:** Edit files in `adapted/` and `skills/`. Never edit `source/` files — they're the baseline for tracking what changed.

---

## Customizing

The skill reads the adapted files at runtime, so changes to them take effect immediately.

**To change how planning works:** edit `adapted/feature-plan.md`
**To add a new tech stack:** add a section to each `adapted/` file
**To change the pipeline:** edit the step's file in `skills/autofeature/steps/` (rules for the whole run are in `skills/autofeature/SKILL.md`)
**To change what phases checkpoint:** find the checkpoint gates in the step files under `skills/autofeature/steps/`

See `MANIFEST.md` for a detailed breakdown of what was kept vs. removed from gstack.

---

## Model efficiency

The pipeline fans out a lot — Explore, Plan, 1–3 architects, the test-runner, 3–5 parallel reviewers,
and the review/market Workflows (4–8 agents each). Every spawn is pinned to the cheapest capable model
tier so the whole fan-out doesn't inherit your (possibly Opus) session model. **Floor is Sonnet** — nothing
runs on Haiku.

- **Sonnet** — the base tier for everything: context, maps, test-runner, planning, all architects, code review, analysts.
- **Opus (fixed)** — the market-review memo, the adversarial bear-case, copy rewrites.
- **Opus (dynamic)** — after the scope gate, `/autofeature` writes a **Model Plan** into the Feature Brief.
  Escalation rules raise specific tasks to Opus for that run: cross-repo scope (Plan, contract broker),
  high-risk surfaces like auth/permissions/payments (Plan, owning architect's design, critical review),
  destructive data migrations (data modeler, Plan), and unclear designs (architects' design). An agent
  that fails its gate twice retries on Opus before an Emergency Stop.

Rules, profiles (`economy` / `balanced` / `quality`) and the per-run `model:` override live in
`orchestrator/model-tiers.md`. Skills and the orchestrator's own loop follow your session model —
**run the command on Sonnet for the cheapest pass**; escalated steps still self-elevate to Opus.

---

## Requirements

- Claude Code (any version)
- `git` with a remote configured
- `gh` CLI for PR creation (falls back to manual instructions if not available)
- The project must have a test command (detected automatically or specified in CLAUDE.md)

No gstack installation required.

---

## Credits

Methodology adapted from [gstack](https://github.com/garrytan/gstack) by Garry Tan (MIT License). The planning, review, and ship workflows are derived from gstack's engineering review, pre-landing review, and ship skills.
