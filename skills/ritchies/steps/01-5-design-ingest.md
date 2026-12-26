## New Step 1.5: Design Ingestion (run BEFORE interrogation)

**Started from an Ardour handoff (Step 0.6 of the pipeline, `skills/autofeature/steps/00-6-ardour.md`)?**
Skip this step and do not ask for a design export: the pack's `flow-map.md` is the Flow Map and its
`shots/` are the screenshots. Only when the pack has no Flow Map, say so and run this step as written.

Ritchies features arrive as **Claude-design HTML exports**, and the flows are only legible when the HTML is **rendered**, not read as text. **Read `${CLAUDE_PLUGIN_ROOT}/ritchies/design-ingest.md` and follow its Phase 1** before Step 2:

- **Ask every run:** "Path to the design export for this feature? (a file or the folder of `.dc.html` screens)". If the user provides nothing, note that ingest is skipped and proceed from their text description only.
- **Check the pack is complete first:** every `dc-import` component and local file it references must be in the folder. If a component is missing, stop and ask for the whole exported folder. If it cites a governance or policy document that isn't there, ask for that too.
- **Render, don't parse** (Chrome DevTools MCP): open each screen at a phone viewport, `take_screenshot` every frame, `take_snapshot` for structure, and `click` through interactive elements to reveal loading/empty/error/sheet states. Prefer the `- Standalone.html` variant; group role/level variants (`… Team Member` vs `… Manager`, `Levels 1-3` vs `4 plus`).
- **Emit the Design Flow Map** to `.autofeature/designs/<feature>-design-<date>.md` (+ screenshots in `design-shots/<feature>/`): ordered screens, per-screen states, the access-level/capability variant table, the data model the UI implies, and any **open design questions** (multiple options shown, ambiguous copy) — surface those to the user, never guess or silently pick between design variants.
- The Flow Map becomes the **UI source of truth**: feed it (and the screenshots) to every architect alongside `ritchies/conventions.md` in Step 5b/7b, and feed the **UI-implied fields** into the API design + `api-contract-broker` so the backend returns what the mockups show.

This runs even for API-only work when a design is provided (the mockups still pin the contract fields). Skip it cleanly when no design is given.

Then run **Step 1.6 (`steps/01-6-design-fit.md`)** before Step 2, with or without a design.
