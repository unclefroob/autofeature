## Override — Step 8: verification (honest, per repo)

**DRIVE THE FEATURE YOU JUST BUILT. FIRST. BEFORE ANY REGRESSION SUITE.**

A build that compiles and a feature that works are different claims, and only the
second is what the ticket asked for. The failure this rule exists to stop is
specific and it has happened: a whole afternoon of Mac time went on re-running
twelve instrumented suites over cards that were ALREADY verified, while the
feature built that same day had never had a single screen opened on any client.
Regression on settled work is the cheapest, safest-feeling thing available and it
is almost never the most valuable. Order of work is:

1. **Drive the new feature on every client you built it for.** Open the screens.
   Fill the inputs. Press the buttons. Confirm the writes landed server-side.
2. Then the automated suites.
3. Then regression over untouched areas — and only if something suggests risk.

**"The API is not deployed" is NEVER a reason to skip step 1.** Run one locally.
It takes about two minutes and every repo already has what it needs:

Start it with the shipped script, which owns the ports, the settings and the waiting, so none of them are written out by hand anywhere else:

```bash
af-ritchies-stack up --api-only [--feature <slug>]   # add web: drop --api-only
```

It finds the repos next to the current one (or under `--root DIR`), starts the in-memory Mongo (:27077) and the API (:3100) in the background with output in `.autofeature/logs/` in the API repo, and waits for each port with a 2-minute deadline from `orchestrator/run-limits.md` section 2. A port that already answers is reused and never started on top of, and one line per piece says started, reused or FAILED with the log path. On a failure it stops what it started and exits non-zero: read the last 30 lines of that log and report, do not wait on. Pass `timeout: 600000` on the call.

Why the settings are what they are (they live in the script): `CATALOG_SYNC_ON_BOOT` publishes any NEW capability key, `--feature <slug>` turns on `<SLUG>_SEED_ON_BOOT` to seed the feature's own fixtures, and `LEVEL_USERS_SEED_ON_BOOT` with `SEED_LEVEL_PASSWORD` creates the level accounts. The mandatory JWT secrets come from the API repo's `.env.local`, or throwaway values when there is none.

When verification is finished, run `af-ritchies-stack down`. It stops only what this run started, never a Mongo or API that was already running, and reports each port as closed. `af-ritchies-stack status` shows what is answering.

Accounts are `11111111`…`77777777` / `local1234`. Point each client at it:
- **Android:** `./gradlew :app:assembleDebug -PapiBaseUrl=http://10.0.2.2:3100` (a slow command, run per "Per repo" below; emulator boot has a 5-minute deadline from `orchestrator/run-limits.md` section 2, and the emulator you start is stopped when you finish)
- **iOS:** launch argument `-api_base_url http://127.0.0.1:3100` — `APIConfig`
  reads that UserDefaults key first, so NO rebuild is needed, and the simulator
  reaches the host's localhost directly. DEBUG accepts plain http.
- **Web:** run `af-ritchies-stack up` without `--api-only`, which also starts the vite dev server on :5174 pointed at the local API, and drive it with Chrome DevTools MCP.

**A NEW CAPABILITY KEY MAKES ITS OWN FEATURE INVISIBLE UNTIL `catalog:sync` RUNS.**
So a missing tile is ambiguous. Resolve it by reading `GET /api/me/permissions`
BEFORE looking at any screen, never by reasoning backwards from a blank space.
And check the Edit-tiles CATALOGUE, not the dashboard grid — the grid is a
user-chosen subset (and is capped, so something may have to come off first), so
absence there is evidence of nothing.

**Confirm writes against the API, not the screen.** Count `/api/<domain>` rows
before and after. Two traps that have each cost real time: the on-screen keyboard
silently swallows taps on pinned action buttons, so a working button looks dead;
and coordinates from a UI dump go stale the moment focus changes the layout, so a
tap lands on the previous field. Both look exactly like product bugs. Before
reporting either, run a control — tap a control you know works and confirm focus
moved.

### The keyboard is a window, and it covers your buttons

Android here is **edge-to-edge**, so the window does NOT shrink when the soft
keyboard opens. A screen with a pinned action bar must say `imePadding()` on its
root, or those actions sit UNDERNEATH the keyboard — present in the semantics
tree, clickable, reporting exactly the bounds you would measure, and physically
behind an IME window that eats the tap. `LoginScreen`, `LockScreen` and the chat
composer already do it; copy them.

This shipped in Forms and the symptom was baffling from the outside: one form
would not submit while another did, from the same build. The difference was that
the failing form's first field takes TYPING, so filling it raises the keyboard,
while the working one is completed by TAPS and never raises it. **A form you fill
by typing was unsubmittable; a form you fill by tapping was fine.** Suspect this
whenever "the button does nothing" depends on which form, not which build.

The log line that settled it is the shape to look for: a tap at the button's own
centre recorded `onValue <field> = 'Ryan '`. The tap that should have submitted
typed a space into the field above.

**`adb shell input keyevent 111` (ESCAPE) does NOT close the IME.** Check with
`adb shell dumpsys input_method | grep mInputShown` — it still reports true.
`keyevent 4` (BACK) does close it. Assuming 111 worked turned every subsequent
dead tap into a mystery and cost most of a debugging session.

**"No error, no write" has more than one cause, and they look identical.**
On one screen it was a buried button; on another client, the same symptom was an
open select menu still eating the tap, so the field was never set and the submit
tap merely dismissed the menu. From the outside both are: tapped, nothing
happened, no message. Only an instrument separates them — a log line caught the
buried-button case typing a space into the field above. So do not diagnose this
symptom from the symptom; and before submitting, assert the CONTROLS hold what
you think you set (read a select's label back), not just that you tapped them.

**Every keyboard-dismissal trick is wrong in some way — verify, do not assume.**
`keyevent 111` does not close the IME on Android (`dumpsys input_method` still
says `mInputShown=true`); `keyevent 4` does. On iOS, swiping down over the form
to dismiss passes across the predictive-text bar, and a swipe that lands on a
suggestion ACCEPTS it — a field typed as "Ryan K" was stored as "Ryan K has ",
which reads exactly like a text-field defect. Use the Return key for single-line
fields and a navigation-bar tap for a textarea, then ASSERT the keyboard is
actually down and ASSERT the field still holds what you typed. A harness that
edits the user's data is worse than one that fails.

**Instrument before you tap again.** Blind tapping answers "did it work"; a
temporary `Log.d` in the handler answers "what actually happened", which is the
question. Add them, read `adb logcat`, remove them before committing. A
layout-level defect like this cannot be seen by any JVM test — the test has to be
instrumented, raise a real keyboard, and assert the control moved above it (and
assert the IME inset is non-zero, so a keyboard that fails to appear fails the
test instead of passing it vacuously).

### One rule, two copies, on opposite sides of a boundary

Three separate bugs in one day, all the same shape, and the shape is sharper than
"do not duplicate":

| The rule | Copy A | Copy B |
|---|---|---|
| which tiles the home grid shows | capabilities-changed path | server-seed path |
| what a Settings row is called | server label | client screen title |
| what a seeded user record holds | the CLI seeder | the in-process seeder |

In every case the copies sat **across a boundary that stopped anyone reading them
together** — two code paths, two repositories, two entry points. That is why
reviewing either side alone looks correct, and why fixing one copy feels
finished.

**The tell is a green test with broken behaviour.** Patch copy A, the test that
covers copy A passes, and the path that actually runs is still wrong. That
happened with the home grid (fixed on one path, still broken on relaunch), with
the labels (landing fixed, screens still saying the old thing), and with the
seeder (CLI patched, boot path untouched, and the new test failed while the code
looked right).

So when you fix something that has a name — an ordering, a label, a default —
**grep for the rule, not the file.** If it appears twice, extract one function
before fixing either. Two careful edits is the failure mode, not the remedy.

### Tap targets, and why a single tap never proves one

Two defects in one day came from the same place, and both looked like working
code and read as harness failures.

**A SwiftUI Button's hit region is its LABEL, not the frame around it.** Stretch
a Button with `.frame(maxWidth: .infinity, alignment: .leading)` and the text
sits hard left while the rest of the row belongs to nobody. `.contentShape`
applied to the Button from the OUTSIDE does not fix it — it does not re-describe
the label. The frames and the shape go ON THE LABEL:

```swift
Button { … } label: {
    Text("Choose a date")
        .frame(maxWidth: .infinity, alignment: .leading)
        .frame(minHeight: 44)
        .contentShape(Rectangle())
}
```

**Then check 44 in BOTH dimensions.** A control 44 tall and 30 wide, sitting
beside another control, gives away taps to its neighbour. Quieter than a dead
button, and therefore later to be reported.

**Never assert on user-facing text by searching for words you chose. Dump and
diff.** A search for "incorrect", "not valid", "wrong", "didn't match" and "did
not match" came back empty against a screen that plainly said *"That code is not
right, or it has expired."* The absence of your own vocabulary was reported as
the absence of a message, and a defect was filed against working code. Copy is
somebody else's choice — take a baseline of the screen's text, act, diff, and
read what actually appeared. That surfaces the wording without your having to
guess a single word of it.

**Do not assume a control's LABEL either, and read state BEFORE you act.** A
helper that looked for a control labelled exactly "Back" found nothing on a
screen whose exit says "Back to dashboard", and reported a dead end on a screen
that exits perfectly well — manufacturing, from the opposite direction, the exact
defect it had been sent to check. The same run read "which screen am I on" AFTER
tapping rather than before, so a transition that did happen printed as one that
did not. Enumerate the controls that are actually present, name the one you
tapped in the log, and sample position before acting as well as after.

**Re-resolve an element at the moment you use it.** A control captured through
`allElementsBoundByIndex` binds a POSITION, not a control. Typing into a field
re-rendered the sheet, the index shifted, and a tap intended for the send-code
button landed on an unrelated row. It was only noticed because the framework
reported "not hittable" against an identifier that had never been asked for.
Anything held across a re-render must be looked up again by predicate.

**A test's wait must EXCEED the app's own timeout, or the test manufactures the
failure it is looking for.** A harness waited 40s for a row while the client was
correctly waiting up to 120s for the response — so on a cold container the test
gave up first and reported a broken screen, while the app was behaving exactly as
designed. The arithmetic is the whole bug:

```
app request timeout   120s
harness wait           40s   <- fails first, every cold start
```

The trap is that it does not fail every run. It fails only when the server is
cold, which is precisely when a reader is primed to believe a cold-start
regression. So the instrument produces its most convincing false positive in the
one condition it was built to test.

When you raise a client timeout, find every wait that **gates on a SERVER
RESPONSE** and now sits under it. A wait on locally-rendered state is not in
scope however small it is — a wait for a button to appear after a local tap sits
under any network timeout and always will, correctly.

That qualifier is not pedantry. Run without it on this suite and you get 107 hits
out of 118 waits, a diff nobody should make and no reason to suspect you are
wrong. With it you get two, and both turn out to be the same assertion on the
same endpoint — which is the tell that it is one mistake made twice rather than
several independent numbers.

The discriminator: does the element's appearance require a network round trip
that has not already happened in this test? One that has not bitten yet is
usually one that runs after something else warmed the server, not one that is
safe.

**"No output" is never evidence on its own.** Five false leads in one night, all
producing nothing and all meaning something different: a tap outside the window,
an element tap that silently scrolled first, a disabled button mistaken for a
covered one, a stale index, and a matcher looking for words nobody wrote. Before
reporting an absence, establish that the instrument could have detected a
presence.

**Whether the keyboard covers a control depends on CONTENT LENGTH, not
construction.** Two sheets with identical code — primary button inside the scroll,
same modifiers — measured +24pt clear and −119pt covered, because one has four
short fields above its button and the other has a free-text area. So "this screen
matches one that is fine" proves nothing, and a screen that passes today fails
when somebody adds a field. Measure each one, and prefer pinning the primary in
`safeAreaInset(edge: .bottom)` (iOS) or `imePadding()` on a pinned bar (Android)
so the answer stops depending on how much text is above it.

**An ELEMENT tap cannot detect this at all.** XCUITest scrolls a control into
view before tapping it, so `element.tap()` passes on a build where the button is
buried — it proves the control is reachable AFTER scrolling, not that a finger
can reach it where it is drawn. Only a tap at an absolute window coordinate sees
the truth. Any keyboard test written with element taps is measuring nothing,
which is a large and quiet category.

**Read `isEnabled` BEFORE tapping, or you cannot tell two failures apart.** "The
button is disabled because the form is incomplete" and "the button is covered by
the keyboard" both look like a tap that did nothing. One is correct behaviour and
one is a defect. A single tap cannot separate them and the wrong one gets filed.

**FIRST CHECK THE CONTROL IS ON SCREEN. This produced a false defect.**

A control 63pt tall starting at y=864 in an 874pt window has NINE points visible.
Its frame is reported in full, `exists`, `isHittable` and `isEnabled` are all
true, and a normalised tap at dx=0.9 lands twenty-two points BELOW the bottom of
the window — outside the app entirely. Nothing in the accessibility tree says so.
The tell is the container: a row whose container is taller than the screen
(402x1242 against a 402x874 window) is inside a scroll view and may be below the
fold.

So a sweep helper must refuse to run, loudly, on a control not fully within the
window. Scroll it into view, re-read the frame, THEN sweep. Without that
precondition the sweep measures VISIBILITY and reports it as a hit region.

**A settle test cannot rescue this, and believing it can is the trap.** The
obvious hypothesis for "dead at one offset, alive at another" is an animation
read too early, so you poll until the tree stops moving. Here the tree never
moved at all — identical element counts on every poll of every run — and that
stability made the false defect look MORE credible. A stable measurement of the
wrong thing is stable. Confirming that nothing is changing does not confirm you
are looking at the right place.

It is also the same shape as the tap-target bug two sections down: the tree
describes something other than what a finger can touch. When a control reports
every property as healthy and still does nothing, stop reading properties and
establish where the tap physically landed.

**Sweep across a control, right side first.** Tapping one point yields a verdict;
sweeping yields a BOUNDARY, and the boundary is what names the cause. Start at
dx=0.9 and only continue if it fails: the far side is the part that breaks, so
one tap there proves the thing that was broken. Starting at dx=0.1 lands on the
words and passes on a build whose right half is still dead — which is exactly how
a half-fix went green here.

**The half-fix was worse than the original bug.** A control dead everywhere gets
reported the first day. A control that works where the developer taps and fails
where the user taps survives every green run until someone with a different thumb
finds it. When a fix turns a reliable failure into an intermittent one, that is a
regression even though more cases now pass.

**Accessibility data will not save you here.** `hittable=true` and `enabled=true`
describe the frame, not the label inside it. The tree agrees with the code and
both disagree with reality, so the only instrument that works is tapping and
watching — take a screenshot rather than continuing to reason about frames you
cannot see.

### Per repo

- **API:** run the jest suite (base test-runner) — it must be green; typecheck + build too (that's the CI gate).
- **Web:** `npm run typecheck` + `npm run lint` (0 errors) + `npm test` (vitest) + `vite build` — all four, locally; SWA CI only builds.
- **iOS: run `/autofeature:ritchies-ios-test`.** Where this machine has no Xcode (`xcodebuild -version` fails), iOS verification is a hand-off to a Claude session on the Mac. On a Mac it runs here; that skill covers picking the right session (**by machine name, never by project name**), what to send, demanding the compile result before anything else, and the simulator pass. It ends in one of four verdicts and forbids warming one into another.

  The wait for the Mac session's reply has a 20-minute deadline (`orchestrator/run-limits.md` section 2); `/autofeature:ritchies-ios-test` (its Learnings section) says what to do when it passes.

  If no Mac is reachable, fall back to `swiftc -typecheck` and report **"compile-checked only"** — never "tested on simulator". Be aware `swiftc` is blind to the project file, so a newly added file that never made it into the target still passes. Default to **"never compiled"** when no compiler ran at all; that is an accurate gap, and it is worth more than a confident guess.
- **Android:** this environment **can** build — try `:app:assembleDebug` with SDK + JDK17 + gradle-8.9 (toolchain details are in `ritchies/conventions.md`, Android section). If the toolchain isn't present, say "compile-checked only / NOT built." Never inflate. A Gradle build is a slow command: follow `orchestrator/run-limits.md` section 1 (20-minute limit, output to a log file, `run_in_background: true` or `timeout: 600000` on the Bash call, exit code as the verdict, stop the daemon you started).

### Then finish the pipeline's own step

This file replaces 8a to 8d of the pipeline's Step 8. Two parts of `${CLAUDE_PLUGIN_ROOT}/skills/autofeature/steps/08-verification.md`
still run, after everything above: **8e** (the weakened-test check, in every repo) and **8f** (drive the real app
as each kind of user, fix what it shows, go round until a round is clean). When a design was ingested, Step 10.6
(`10-6-design-parity.md`) is part of each 8f round. For an iOS client on a machine without Xcode, the Mac session
does the driving, and what it has not reported is "not tested".
