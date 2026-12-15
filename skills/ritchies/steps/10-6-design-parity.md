## New Step 10.6: Design Parity (after ship, only if a design was ingested)

If Step 1.5 produced a Design Flow Map, run **Phase 2 of `${CLAUDE_PLUGIN_ROOT}/ritchies/design-ingest.md`** to verify the built app matches the design (reusing the `adapted/feature-test.md` / `/autofeature:test` machinery):
- Drive the built app at the access level(s) the design targets — web via Chrome DevTools MCP, iOS in the simulator, Android in the emulator — and `take_screenshot` of each screen/state the Flow Map listed.
- Compare each built screen against its `design-shots/<feature>/` reference: layout, the elements the Flow Map named, the correct per-level variant, and the states (empty/error/loading). Report **per-screen PASS / DIVERGES (what differs) / MISSING**.
- Advisory only — hand divergences back to the user or into a follow-up run; do not silently rewrite the app or the design to force a match. Brand/token exactness defers to the `ritchies-design` skill. Note honestly which platforms you could actually drive (e.g. iOS may be compile-only with no simulator).
