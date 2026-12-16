## New Step 1.6: Design Fit (after ingestion, BEFORE interrogation)

Design packs and ideas often come from someone who doesn't know what the app already does. This
step checks the design against the app as it is today, before anything is planned. **Read
`${CLAUDE_PLUGIN_ROOT}/ritchies/design-fit.md` and follow it.**

- **When:** always after Step 1.5. With no design ingested, run it on the feature request text.
  It is cheap, and a text idea can conflict with the app as easily as a mockup.
- **Survey:** one read-only `autofeature:stack-surveyor` per Ritchies repo, all in one message,
  on Sonnet. Each one finds what already exists for every element of the design.
- **Sort:** every screen and element is REUSE, EXTEND, NEW, HOUSE RULE, CONFLICT or UNCLEAR.
  House rules (brand, icons, UX states, components) are applied without asking. Conflicts
  (navigation, duplicate features, access by title, data with no source, platform split, auth,
  too big for one feature) each get a proposed adaptation.
- **Write:** `## Fit against the app today` and `## Agreed build` into the Flow Map, and the
  questions in plain English to `.autofeature/designs/<feature>-stakeholder-questions-<date>.md`,
  ready to send.
- **Stop on any CONFLICT or UNCLEAR, in both modes.** Ask the user about each one: build the
  adaptation, build as designed, ask the stakeholder (pause the run and write a checkpoint), or
  leave it out.

From here on, `## Agreed build` is what gets built. The mockup shows intent and content.
