## New Step 10.6: Design Parity (inside Step 8, before review and ship, only if a design was ingested)

The design is what the client judges the product on, so this decides whether the work is finished. It
runs with the pipeline's Step 8f and shares its rounds. It keeps its old number because other files
name it.

**Started from an Ardour handoff?** The pack's Flow Map counts as an ingested design, so this step runs.
The references are the pack's `shots/` (under the brief's `**Ardour pack:**` path), matched by screen id,
and the brief's "Design fit" is the `## Agreed build`.

If Step 1.5 produced a Design Flow Map, run **Phase 2 of `${CLAUDE_PLUGIN_ROOT}/ritchies/design-ingest.md`** to verify the built app matches the design (reusing the `adapted/feature-test.md` / `/autofeature:test` machinery):
- Drive the built app at the access level(s) the design targets — web via Chrome DevTools MCP, iOS in the simulator, Android in the emulator — and `take_screenshot` of each screen/state the Flow Map listed.
- Compare each built screen against its `design-shots/<feature>/` reference: layout, the elements the Flow Map named, the correct per-level variant, and the states (empty/error/loading). Check against `## Agreed build` (Step 1.6) first, the screenshot second. Report **per-screen PASS / ADAPTED (differs from the screenshot as agreed: name the decision) / DIVERGES (what differs, not agreed) / MISSING**.
- **DIVERGES and MISSING are fixed in this run,** then the screen is compared again. The app changes to match the design, never the other way round. Where matching it would break something the app already does, that is a conflict for Step 1.6, not a reason to leave it. What is still open when the rounds run out goes at the top of the report, which then says NOT READY. Brand/token exactness defers to the `ritchies-design` skill. Note honestly which platforms you could actually drive (e.g. iOS may be compile-only with no simulator).
