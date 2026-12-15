## Step 4: The simulator pass

**Drive the simulator through its own tooling. Never by controlling the screen.**

State this in the brief, in as many words, because it is the single instruction most likely to be
quietly ignored — screen control feels like testing and produces confident-sounding reports that
mean nothing.

**Not allowed:** computer-use, moving a pointer, clicking pixel coordinates, or any
screenshot-look-then-click loop. Coordinates move with device size, dynamic type, locale and every
layout change; a click that lands on the wrong element fails **silently** and reads as a pass; and a
model interpreting pixels will cheerfully report a screen it has misread. None of it is repeatable
and none of it can ever run unattended.

**Two tools, two jobs:**

| Tool | Drives | Use it for |
|---|---|---|
| `xcrun simctl` | the **device** | boot/`bootstatus`, install, launch (`--console` for stdout), `openurl` for deep links, `privacy` grants, `push`, `status_bar` overrides, `io screenshot`, `log stream --predicate`, `get_app_container` for inspecting sandboxed files |
| **XCUITest** | the **app's UI** | the actual taps, typing and assertions — elements addressed by accessibility identifier, never by position |

The `all-ios-skills:ios-simulator` skill covers the `simctl` half in detail; hand it to the Mac
session rather than re-deriving the commands.

**Screenshots and `log stream` are EVIDENCE, captured to show what happened. They are never the
control mechanism.**

**If an element cannot be addressed, that is a finding, not a reason to fall back to coordinates.**
Add an `accessibilityIdentifier` (or a label) in the app and treat it as part of the change —
untestable UI is a defect worth fixing while you are in there, and every control this pipeline adds
should be reachable by name from the day it ships.

Ask for the checks that would actually catch a regression, phrased as observable outcomes rather
than as "check X works":

- The **specific user action from the ticket**, and what should now happen instead of the old
  behaviour. Name both.
- Anything **deliberately left alone** — it must still behave the old way. A viewer that swallows
  the types it cannot render is a worse bug than the one being fixed.
- Anything **verified only in unit tests on the API side**, confirmed end to end through the UI.
  Server-side behaviour proven only by a jest assertion is the highest-value thing a simulator run
  can retire.
- The **error path**, forced — kill the API mid-action. Expect an honest message and a retry that
  actually recovers, not a permanent spinner.
