---
name: ritchies-design-ingest
purpose: Turn Claude-design HTML exports into a rendered Design Flow Map + screenshots that drive the build, and verify the built app against them
status: CUSTOM
---

# Ritchies Design Ingestion

Ritchies features arrive as **Claude-design HTML exports**, and the real spec — the screens, the per-role/per-level variants, the states, the flow between them — is only legible when the HTML is **rendered**, not when the markup is read as text. These exports are large (often >1 MB), JS-driven, and use non-semantic markup, so grepping the DOM misses most of the flow. **Always render.**

**Chrome DevTools MCP works on this machine — verified 2026-08-24** end to end against `Chat - Working.dc.html`: `file://` load, `take_snapshot`, `click` into the hidden L7 System-admin panel, `take_screenshot`. If a run claims it "can't launch a browser", that is a bug to diagnose, not a reason to skip Phase 1. **Read the two viewport gotchas in step 2 first — a silent no-op there is the usual cause of a rendering attempt that looks broken.**

**Text-read fallback (only when the browser genuinely will not start).** The `.dc.html` is a single-file app whose content sits in named arrays and boolean section flags, usually in the last third of the file — a row list like `adminRows`, a section flag like `sc.showAdmin`, per-panel flags like `admIsAudit` / `admIsCompliance` / `admIsExport`. Grep for the row or section names the user mentioned, then read the surrounding block. That is enough to diff **copy, row order, and which panels exist**. It is **not** enough to judge layout, spacing, or which states are reachable, so mark the Flow Map's per-screen states **unverified** and say plainly that the Phase 2 parity check cannot run.

Two phases: **Ingest** (front of the pipeline, produces the Design Flow Map) and **Parity** (after the build, verifies the app matches).

## What the exports look like

- Delivered as a folder (often an unzipped download) like `<something>/mobile-app-splash-screen-design/project/` containing many `*.dc.html` files.
- Each `*.dc.html` is the **editable canvas** format (heavy, includes editor runtime). Many have a sibling `<name> - Standalone.html` — the **clean rendered** version. **Prefer the `- Standalone.html` for rendering** when present; fall back to the `.dc.html`.
- One feature usually spans **several files**, including role/level variants: e.g. `Chat - Team Member`, `Chat Design B - Manager`, `Settings Phone Levels 1-3` vs `Settings Phone Levels 4 plus`, `FINAL Dashboard Access Levels`. `FINAL …` / `Working` generally supersede earlier drafts.
- Files are phone mockups — render at a phone viewport.

## Phase 1 — Ingest (before interrogation)

### 1. Get the path (ask every run)
Prompt: **"Path to the design export for this feature? (a file or the folder of `.dc.html` screens)"** Do not auto-scan. Accept a single file or a directory. If a directory, list the candidate screens and confirm which belong to this feature (prefer `FINAL`/`Working`, prefer `- Standalone.html`, drop obvious old drafts and `copy` duplicates). If the user gives nothing, tell them the ingest is skipped and the build proceeds from their text description only.

### 1b. Check the pack is complete (before rendering)
A `.dc.html` is often not self-contained. Screens are pulled in as components
(`<dc-import name="OnboardingPhone" level="2">`), and the page loads a runtime and the design
system from folders beside it. A single file uploaded on its own renders its headings and empty
phone frames, which looks like a mockup with no screens rather than a broken one.

```bash
F=<literal file>; DIR=$(dirname "$F")
grep -oE '<dc-import[^>]*name="[^"]+"' "$F" | sed -E 's/.*name="([^"]+)".*/\1/' | sort -u |
  while read -r n; do
    hit=$(find "$DIR" -maxdepth 3 -iname "*$n*" | head -1)
    echo "component $n: ${hit:-MISSING}"
  done
grep -oE '(src|href)="\.?/?[^"#:]+"' "$F" | sed -E 's/^(src|href)="//; s/"$//' | sort -u |
  while read -r p; do [ -e "$DIR/$p" ] && echo "file $p: ok" || echo "file $p: MISSING"; done
grep -oE '§ ?[0-9]+(\.[0-9]+)*' "$F" | sort -u | tr '\n' ' '; echo
grep -oE '[A-Z][A-Za-z&]+( [A-Z][A-Za-z&]+)* (Governance|Policy|Procedure|Framework|SOP)( v?[0-9.]+)?' "$F" | sort -u
```

- **Any component MISSING:** stop and ask for the whole exported folder (the unzipped download,
  not one file). Do not render, and do not fall back to reading the text: the screens are not in
  this file, so there is nothing to read.
- **Only runtime or design-system files MISSING** (`support.js`, `_runtime/`, `_ds/`): ask for the
  folder too. If the user can't provide it, carry on, and mark layout and states "unverified".
- **Section numbers or a named governance or policy document:** the pack is built on a document
  that is not in it. Record the name under Open design questions and ask for it. Step 1.6 needs
  it to sort the rules.

### 2. Render every screen (Chrome DevTools MCP)
For each selected file, using the `mcp__chrome-devtools__*` tools:
- `new_page` / `navigate_page` to the local `file://<absolute-path>` URL. (If a `file://` load is blocked or renders blank, serve the folder — `python3 -m http.server` in the export dir, started with `run_in_background: true` after checking the port is free, wait for it at most 2 minutes per `orchestrator/run-limits.md`, and stop it when rendering is done — and open `http://localhost:<port>/<file>`.)
- **Set the viewport with `emulate`, not `resize_page`.** On this machine the browser window is Wayland-managed and `resize_page` **silently no-ops** — it returns a success-looking page list while `window.innerWidth` stays at the desktop width, so every screenshot comes back as a wide desktop board and the run looks broken. Use `emulate` with `viewport: "390x844x3,mobile,touch"`, which overrides device metrics at the CDP level and does work. Confirm with `evaluate_script(() => window.innerWidth)` before screenshotting.
- **A `.dc.html` is a canvas, not a screen.** It holds many phone frames laid out side by side (all seven access levels on one board), so a full-page screenshot of it is a contact sheet, not a screen. Screenshot individual frames by `uid` from the snapshot, or prefer the `- Standalone.html` sibling, which is a single phone.
- `take_screenshot` (full page) → save to `.autofeature/designs/design-shots/<feature>/<screen-name>.png`.
- `take_snapshot` (accessibility tree) to capture the structure/labels/text for the Flow Map — this is your reliable read of the content, not a grep of the HTML.

### 3. Surface interaction-only flows
Static frames show one state; interactions reveal the rest. From the snapshot, enumerate interactive elements (tabs, buttons, toggles, list rows, FABs). For each meaningful one: `click` it, `take_screenshot` of the revealed state, note the transition, then return. Capture at minimum: default, and any loading / empty / error / expanded / sheet / modal states the design includes. Stop when clicks stop revealing new screens.

### 4. Read the variants
When multiple files are role/level variants of the same surface, render each and record **what differs by `AccessLevel` / capability** (which tiles, actions, sections appear at level 1 vs 4 vs 7). This maps directly onto the app's `AccessModel` / `TileCatalog` gating — capture it as a gate table, not prose.

### 5. Emit the Design Flow Map
Write `.autofeature/designs/<feature>-design-<date>.md`:

```markdown
# Design Flow Map — <feature>

Source files: [list, with which is authoritative]
Rendered: <N> screens, <M> interaction states (screenshots in design-shots/<feature>/)

## Screens (in flow order)
1. <ScreenName> — <one-line purpose> — ![](design-shots/<feature>/<screen>.png)
   - Key elements: [from snapshot — headers, lists, actions, inputs]
   - Reached from: <prev screen + trigger> ; leads to: <next screen + trigger>
2. ...

## States per screen
- <Screen>: default / loading / empty / error / <sheet|modal> — [which the design shows]

## Access-level / capability variants
| Surface / element | L1 | L2 | L4 | L7 | capability |
|---|---|---|---|---|---|
| <tile/action> | ✓/�— | ... | ... | ... | <cap key> |

## Data model implied by the UI
- <entity>: fields visible in the mockups → [name, type, source] — flag any the API must return

## Rules the design states
- <gate / ordering / no-override / trigger / notification> — <where it appears, and its § if cited>

## Source documents
- <name> — provided / cited but not provided

## Open design questions (do NOT guess — surface to the user)
- Multiple options present (e.g. "Chat Design A vs Design B") → which to build?
- Anything shown but ambiguous (placeholder copy, lorem, inconsistent states)
```

### 6. Hand-offs
- The Flow Map is the **UI source of truth** fed to every architect alongside `ritchies/conventions.md`. Screens/states/variants map to: web pages+routes, iOS `Features/<Name>/` views + `AccessModel`, Android `ui/<feature>/` screens + `AccessModel`.
- **Fields visible in the design that the API must supply** are contract inputs — feed them to the API design and `api-contract-broker` so the backend returns them.
- **Never invent flows the design doesn't show, and never silently pick between design options** — list them under Open design questions and ask.
- **Next, check fit (`ritchies/design-fit.md`, Step 1.6).** The Flow Map records what the design shows; the fit step decides what to build. Once it has run, its `## Agreed build` section outranks the literal screens for every architect, and the screenshots show intent and content.

## Phase 2 — Parity (after the build)

Before review and ship, verify the built app renders the design's flows. Reuse the `adapted/feature-test.md` / `/autofeature:test` machinery:
- Drive the built app — web via Chrome DevTools MCP at the preview/local URL; iOS in the simulator / Android in the emulator — logged in at the access level(s) the design targets.
- Walk the same flow, `take_screenshot` of each screen/state captured in Phase 1.
- Compare each built screen against `## Agreed build` in the Flow Map first, then its `design-shots/` reference: layout, presence of the elements the Flow Map listed, the correct per-level variant, and the states (empty/error/loading). Report **per-screen PASS / ADAPTED (differs from the screenshot as agreed in Step 1.6: name the decision) / DIVERGES (what differs, not agreed) / MISSING**. A REUSE element passes when the build opens the existing feature.
- DIVERGES and MISSING are fixed in the same run and compared again (`skills/ritchies/steps/10-6-design-parity.md`). Never rewrite the design to force a match. Brand/token exactness defers to the `ritchies-design` skill.

## Notes
- The mockups are already brand-styled, but architects still take tokens from the `ritchies-design` skill; every client is on `#0039A6` now (the old web/mobile blue split is resolved), and the style guide V15 is the final authority where a mockup and the skill disagree.
- Keep screenshots in `.autofeature/designs/design-shots/<feature>/` so the Flow Map, the PR, and the parity check all reference the same images.
