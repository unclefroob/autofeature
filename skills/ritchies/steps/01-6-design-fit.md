## New Step 1.6: Design Fit (after ingestion, BEFORE interrogation)

Design packs and ideas often come from someone who doesn't know what the app already does. This
step checks the design against the app as it is today, before anything is planned. **Read
`${CLAUDE_PLUGIN_ROOT}/ritchies/design-fit.md` and follow it.**

- **Started from an Ardour handoff?** Do not run the fit again from nothing. The brief's
  "Design fit" is the `## Agreed build`, and Ardour's check against the app is where it came from.
  Survey only the rows `${CLAUDE_PLUGIN_ROOT}/orchestrator/ardour-pack.md` sections 2c and 2d sent
  back (code that moved, facts found wrong). A row that comes back CONFLICT or UNCLEAR stops the run,
  as below. One the pack already marked that way was left out when it was loaded: do not ask again. No stakeholder questions file is written: Ardour's `client-questions.md` already is one.
- **When:** always after Step 1.5. With no design ingested, run it on the feature request text.
  It is cheap, and a text idea can conflict with the app as easily as a mockup.
- **Survey GitHub, not the checkout:** fetch each repo and survey a detached copy of
  `origin/main` (`origin/staging` where it is ahead, as on `ritchies-mobile`). Checkouts are often
  on old feature branches; surveying one is how an existing feature gets built twice.
- **Survey:** one read-only `autofeature:stack-surveyor` per Ritchies repo, all in one message,
  on Sonnet. Each one finds what already exists for every screen, element and rule of the
  design, which scopes the access model can express, and which outside systems have an
  integration.
- **Sort:** every screen and element is REUSE, EXTEND, NEW, HOUSE RULE, CONFLICT or UNCLEAR.
  Rules (gates, no-overrides, triggers, notifications) are sorted like screens. House rules
  (brand, icons, UX states, components) are applied without asking. Conflicts (navigation,
  duplicate features, access by title or by a scope the model can't express, data with no
  source, platform split, auth, a rule only another system can enforce, too big for one
  feature) each get a proposed adaptation. A split is ordered by dependency: what the platform
  owns first, outside systems last.
- **Write:** `## Fit against the app today` and `## Agreed build` into the Flow Map, and the
  questions in plain English to `.autofeature/designs/<feature>-stakeholder-questions-<date>.md`,
  ready to send.
- **Stop on any CONFLICT or UNCLEAR, in both modes.** Ask the user about each one: build the
  adaptation, build as designed, ask the stakeholder (pause the run and write a checkpoint), or
  leave it out.

From here on, `## Agreed build` is what gets built. The mockup shows intent and content.
