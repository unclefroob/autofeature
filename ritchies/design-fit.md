---
name: ritchies-design-fit
purpose: Check a stakeholder's design (or idea) against the app as it exists today, decide what to build instead of the literal mockup, and turn every real conflict into a plain-English question
status: CUSTOM
---

# Ritchies Design Fit

Design packs for the Ritchies app usually come from a stakeholder who isn't technical. They show
what the person wants to see, drawn without knowing what the app already does. A pack can redraw
a screen that already exists, add a tab bar to an app that has none, gate on job titles the RBAC
model doesn't use, or show numbers no system in the business can supply. Building it as drawn
fights the app. Silently "fixing" it builds something nobody agreed to.

This step sits between the two. It compares every screen and element in the Design Flow Map
with the four repos, sorts each one, proposes what to build instead where it doesn't fit, and
asks about anything that is a product decision rather than a house rule.

**The mockup shows intent, not a spec.** What the stakeholder wants to happen is the
requirement. The layout, navigation and component they happened to draw are a suggestion. Keep
the intent and fit the form to the app.

## Inputs

- The Design Flow Map from Step 1.5 (`.autofeature/designs/<feature>-design-<date>.md`) and its
  screenshots. With no design ingested, use the feature request text. The same checks apply,
  with fewer elements to sort.
- `ritchies/conventions.md`: what the app's patterns are.
- The repos as they are today: never what the conventions file says they should be.

## 1. Survey the repos (parallel, read-only)

Resolve the repo paths as `steps/04-cross-repo.md` does. Survey `ritchies-platform-api`,
`ritchies-platform-web`, `ritchies-mobile` and `ritchies-android`. Add `ritchies-recruitment-api`
and `ritchies-careers-web` when the design touches recruitment (vacancies, applicants, candidates,
interviews, offers, careers). Skip a repo that is missing and say so in the report.

Spawn one `autofeature:stack-surveyor` per repo, **all in one message**, `model: "sonnet"`,
`run_in_background: false`. Stacks: API repos `express-mongo`, web repos `react`, `ritchies-mobile`
`swift`, `ritchies-android` `kotlin-compose`. Pass each one:

```
Repo: <literal path>
Stack: <stack>
Conventions: <literal path to ritchies/conventions.md>
Surface: navigation, existing features, data and access
Question (verbatim): A stakeholder has proposed the design in <literal Flow Map path>
  (screenshots in <literal design-shots dir>). Read it. For every screen and every element it
  lists, find what already exists in THIS repo that does the same job or the same kind of job:
  a screen, route, tile, component, model, endpoint, capability key, or service. Then answer
  the fit checks below for this repo.

  Fit checks:
  1. Navigation: how does a user reach a feature in this app today (file:line)? Does the design
     reach its screens the same way, or does it add a tab bar, side menu, new home screen or a
     second way in?
  2. Overlap: does any screen or flow in the design duplicate or contradict a feature that
     already exists here? Name the feature and the files.
  3. Access: the design's roles or levels: which capability keys in this repo would gate them?
     Which would have to be new?
  4. Data: for each value the design shows (names, counts, totals, statuses, dates, money),
     where does it come from in this repo? Mark any value with no model, endpoint or field
     behind it "no source".
  5. Components: which existing components should the screens be built from instead of
     redrawing them?

Report in this shape instead of your usual report sections, under 1000 words:
  ## Elements
  | Flow Map element | Exists here as (file:line, or "nothing") | Fit check that applies | Note |
  ## Navigation today
  ## Capability keys (existing / would be new)
  ## Values with no source
Every claim cites a file. Mark anything you could not verify "unverified".
```

## 2. Sort every element

Merge the reports. Give every screen and element in the Flow Map exactly one class:

| Class | Meaning | What gets built |
|---|---|---|
| **REUSE** | It already exists and does this job. | Nothing new: link to or open the existing feature. |
| **EXTEND** | An existing screen, model or endpoint gains it. | A change to the existing thing, in its existing shape. |
| **NEW** | New, and fits the app's patterns. | Build it, from existing components. |
| **HOUSE RULE** | Differs from the app only in ways the conventions already decide (colour, icons, spacing, missing loading/failed/empty states, a component redrawn by hand). | The house version. **Not a question**: listed so the stakeholder isn't surprised. |
| **CONFLICT** | Fights how the app works (see below). | Nothing until decided. Propose an adaptation. |
| **UNCLEAR** | You can't tell what the stakeholder wants. | Nothing until answered. |

### What counts as a CONFLICT in this app

1. **Navigation.** The app has no tab bar, side menu or drawer. Features are dashboard tiles,
   gated by capability and rendered inline (iOS `DashboardView`, Android `DashboardScreen`, web
   routes under `/app` or `/admin`). A design that adds a tab, a new home screen or a second
   route to an existing feature conflicts. Usual adaptation: a tile and an inline module.
2. **Duplicate or contradicting feature.** The design redraws something that exists
   (announcements, chat, tasks, calendar, forms, company links, settings, account, recruitment)
   with different behaviour. If the behaviour is the same, it is REUSE. If it changes how the
   existing feature works for everyone, it is a conflict.
3. **Access by title or level.** Capabilities are the authority. The 1-7 level is a preset and
   a label. A design that shows "Managers see X" needs a capability, not a level check. A new
   capability is a catalog change plus `npm run catalog:sync` in every environment. That is not
   a conflict on its own, but list it. Gating by level alone, or a rule the client would have
   to work out for itself, is a conflict: the server authors the verdict.
4. **No source for the data.** Every value on screen needs a system of record. Pay, rosters,
   sales, stock or anything else from a system the platform doesn't integrate with is a
   conflict. Never fill it with made-up numbers: it is cut, shown as SOON, or sourced. The
   stakeholder picks which.
5. **Platform split.** Recruitment is web-only. Everything else ships on all four clients and is
   mobile-first. A design drawn for one platform only, for a non-recruitment feature, needs the
   other platforms decided. A recruitment design drawn for phones conflicts.
6. **Auth.** Sign-in is by 8-digit employee number. Email or social sign-in, or anonymous
   access to staff data, conflicts.
7. **Too big for one feature.** A pack that is really several features (a new area of the app
   with five unrelated screens). Propose a split and which part to build first.

A conflict always gets a proposed adaptation: the nearest thing that keeps the stakeholder's
intent and fits the app. "Remove it" is an adaptation only when nothing else would serve the
intent.

## 3. Write the fit into the Flow Map

Append to the Flow Map file. Every later step already reads it.

```markdown
## Fit against the app today

Surveyed: <repos, with the commit each was on>. Missing: <repos>.

| # | Flow Map element | Class | Exists today as | Build |
|---|---|---|---|---|
| 1 | <screen / element> | REUSE / EXTEND / NEW / HOUSE RULE / CONFLICT / UNCLEAR | <file:line or —> | <what gets built, or "waiting on Q2"> |

### House-rule changes (no decision needed)
- <element>: <what the app does instead, and the rule>

### Conflicts and open questions
- **Q1 (<element>, conflict: <check>)**: <the conflict in one sentence> · Proposed: <adaptation>

## Agreed build
<filled in after the decisions: the list of screens and changes that will be built, in flow
order, each REUSE / EXTEND / NEW, with the decision behind each adapted one>
```

Then write the questions on their own to `.autofeature/designs/<feature>-stakeholder-questions-<date>.md`,
in words the stakeholder will understand without help. No file names, no capability keys, no
"API". Each question names the screen (with its screenshot), says what the app does today, what
the design does differently, and offers the proposed adaptation as the first option:

> **The Rosters screen (screenshot 3).** In the app today, every feature opens from a tile on
> the home screen. This design adds a bar along the bottom with Rosters in it. Is it OK for
> Rosters to be a tile on the home screen like everything else, or do you need it on every
> screen?

That file is meant to be sent as it is.

## 4. Decide

If there are no CONFLICT or UNCLEAR rows, show the table, copy it to `## Agreed build`, and
continue.

Otherwise **stop, in both modes**. In automated mode this counts as a User Challenge: building a
conflict as drawn contradicts the app, and adapting it silently contradicts the stakeholder.
Show the table, then ask with `AskUserQuestion`. Each conflict or unclear row is one question,
at most four per call:

- **Build the proposed adaptation (Recommended)**
- **Build it as designed**: say plainly what that costs (a second navigation pattern, a new
  capability, a value with no source).
- **Ask the stakeholder first**: pause this run.
- **Leave it out of this build**

When any answer is "Ask the stakeholder first", point the user to the questions file, write a
checkpoint (`.autofeature/checkpoints/<YYYYMMDD-HHMMSS>-design-fit.md` with the Flow Map path and
the answered questions) and stop the run. The next run resumes here with the stakeholder's
answers.

Record each decision in the Flow Map under `## Agreed build`: who decided ("the user, in the run" or
"the stakeholder, by reply") and the answer. "Build it as designed" goes in as a decision, not a
finding: the review and the parity check must not flag it again.

## 5. Hand-offs

- **Step 2 (interrogation)** copies the `## Agreed build` list into the Feature Brief under
  `## Design fit`, so the planner, the Step 4.5 product review and the contract broker work from
  it. Don't ask again about anything decided here.
- **Architects (Steps 5b and 7b)** build `## Agreed build`, not the literal mockup. A REUSE
  element is linked to, never rebuilt. An EXTEND element is changed in its existing file. The
  screenshots still show intent and content.
- **Parity (Step 10.6)** compares the build with `## Agreed build`. An agreed adaptation that
  differs from the screenshot is **ADAPTED**, not DIVERGES.
