---
name: ritchies-ios-test
description: |
  Build and test a Ritchies iOS change on a real simulator, from a machine that cannot compile Swift.
  This box has no Xcode. The only route to a compiler is a Claude session on the Mac, so this skill is
  mostly about driving that hand-off well: what to send, what to demand back first, and how to tell a
  session that is working from one that never got your message.
  Drives the simulator through simctl + XCUITest, never by controlling the screen — pixel-clicking fails
  silently and reads as a pass.
  Ends with an honest verdict — "built and simulator-verified", "compiled only", or "never compiled" —
  and never inflates one into another.
  Invoke as: /autofeature:ritchies-ios-test [<what changed / Trello #>]
model: sonnet
allowed-tools:
  - Bash
  - Read
  - Grep
  - Glob
  - ListAgents
  - SendMessage
  - AskUserQuestion
  - Skill
---

**Models.** Every agent this command spawns names its model and passes `run_in_background: false`, per `${CLAUDE_PLUGIN_ROOT}/orchestrator/model-tiers.md`. Fable is used only when the request says `model: fable`. If your environment says you are running on a Fable model, say once: "This session is on Fable, so the orchestration follows Fable after this turn. Agents stay on Sonnet and Opus." Then carry on.

# Ritchies — iOS build & simulator test

`ritchies-mobile` cannot be compiled on the Linux box this skill usually runs from. There is no Xcode,
no `xcodebuild`, no simulator. Every claim about iOS therefore comes from somewhere else, and the
whole point of this skill is to make that somewhere else reliable and to keep the reporting honest.

**The cardinal rule:** never describe iOS work as tested unless a compiler and a simulator actually
ran. "It follows the same pattern as the file next to it" is not evidence. Say
`never compiled` and move on — an accurate gap is worth more than a confident guess.

---


## Drive the feature. A compile is not a test.

The Mac session's time is the scarcest resource in this pipeline, so spend it on
the feature that was just built BEFORE any regression suite. Re-running settled
suites while the new feature has never had a screen opened is the failure this
section exists to prevent, and it has happened: twelve instrumented suites re-run
over already-verified cards, while that day's feature went undriven on every
client.

Send the Mac session, in this order:
1. **compile** — demand the result before anything else;
2. **drive the new feature** — every screen, every state, the writes confirmed
   against the API rather than the screen;
3. the existing suites;
4. regression elsewhere, only if something suggests risk.

**Never gate 2 on a deployed API.** The Mac has every repo. A local API is about
two minutes of work (`.dev-mongo.mjs` + `CATALOG_SYNC_ON_BOOT=on` +
`<FEATURE>_SEED_ON_BOOT=on`; the exact two-call start, with every setting on the
command itself, is in the local API snippet in `ritchies.md` Step 8, and the
wait for it to come up has a 2-minute deadline from `orchestrator/run-limits.md`
section 2), and the simulator is pointed at it with the launch
argument `-api_base_url http://127.0.0.1:3100` — `APIConfig` reads that
UserDefaults key first, so no rebuild, and the simulator reaches the host's
localhost directly.

If a capability key is new, the feature is INVISIBLE until `catalog:sync` runs.
Read `GET /api/me/permissions` before looking at a screen, so an absent tile is
diagnosed rather than guessed at.


## Step 0: Do you already have the answer?

If a Mac session has ALREADY built this exact commit and reported, skip to Step 5 and write the
verdict. Re-running a green build to feel thorough wastes ten minutes of someone else's machine.

---

## Step 1: Push first, always

The Mac pulls from GitHub. It cannot see your working tree. So:

1. Commit and push the branch.
2. Note the **exact SHA**. Every message you send about this work names that SHA.

A brief that says "the latest code" against a Mac that pulled ten minutes ago produces a green build
of the wrong commit, which is worse than no build at all.

---

## Step 2: Find a Mac — by machine, not by project

`ListAgents`, then pick a session **whose name identifies the machine**, e.g. one containing
`macbook`, `mac`, `mbp`.

**Do not pick a session because its name matches the project.** A session called
`Ritchies Specialist` is named after the work, not the hardware, and may be running on Linux, in the
cloud, or anywhere else. This has already cost a real session four unanswered messages and a wrong
report to the user. If no name clearly identifies a Mac, **ask the user which session has Xcode**
rather than guessing.

If the target has no history with this work, write the brief from scratch — repo, what changed, why.
Assume zero context.

---

## Step 3: The brief — demand the TEST build, not the compile

Ask for `xcodebuild test` (or at minimum a build of the test targets), never `xcodebuild build` alone. They are different questions and they give different answers: a `@MainActor` annotation on a type whose pure static the unit tests call synchronously leaves the APP building clean and the test target refusing to compile. A green `xcodebuild build` is not evidence the suite can run, and a branch handed over on one is a branch whose tests nobody can execute.

Ask for the test COUNT with the result. A number that moved tells you a merge brought its own tests, and a number that did not move when it should have is the cheapest signal that something compiled but was skipped.

Send ONE message containing:

- **Repo + SHA**, and that XcodeGen is in use, so there is no `.xcodeproj` in the tree and
  `xcodegen` must run before any build.
- **Every file added or changed**, by path, one line each.
- **The specific risks you could not check yourself**, named. Anything you already verified against
  the codebase, say so and say *don't change it* — otherwise a helpful session will "fix" working
  code into something off-pattern.
- **The order of work, and an explicit instruction not to batch**:

  > Send the compile result IMMEDIATELY — pass, or the exact error text. Don't fix anything yet,
  > don't move on.

- **Any runtime dependency.** New endpoints that are on `main` but NOT DEPLOYED will 404 against the
  dev backend. Say so, and say the app can be pointed elsewhere via the `api_base_url` UserDefaults
  key without a rebuild.
- **How the simulator is to be driven**, stated in the brief rather than assumed: `xcrun simctl` for
  the device and XCUITest for the UI, and **no screen control** — no computer-use, no pointer, no
  clicking coordinates, no screenshot-then-click. See Step 4 for why, and say it plainly; a session
  told only "test it on the simulator" will often reach for the screen.
- **The time limits.** Tell the Mac session to follow `orchestrator/run-limits.md` if it has the
  plugin, otherwise state them: a build or test run gets a limit and goes to a log file with its
  exit code reported, simulator boot waits at most 5 minutes, and anything it starts it stops.
- **An explicit invitation to report blockage**: "a `blocked because X` reply is far more useful to
  me than silence."

The minimal ask, if the full brief is too much for them to take on:

```
git pull                                  # main @ <SHA>
xcodegen
xcodebuild -scheme Ritchies \
  -destination 'platform=iOS Simulator,name=iPhone 16 Pro' build
```

That one result unblocks everything else.

---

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

---

## Step 5: The verdict

Exactly one of these, and never a warmer one than the evidence supports:

| Verdict | Means |
|---|---|
| `built + simulator-verified` | Compiled, tests ran, and the flows were driven on a simulator. |
| `built + tests green` | Compiled and the unit tests ran. Nothing was driven. |
| `compile-checked only` | A type-check ran. Say what could not be caught — `swiftc -typecheck` is blind to the project file, so an added file that is not in the target still "passes". |
| `never compiled` | No compiler ran. The default until proven otherwise. |

Report which SHA the verdict applies to. A verdict silently inherited by later commits is how
"tested" ends up attached to code nobody built.

---

## Traps that have actually cost hours

Each of these was paid for once. None is guessable from the failure message.

### A failure almost never names its cause

This is the meta-trap, and every specific one below is an instance of it. **A
swallowed tap never reports at the tap — it reports at the next assertion that
depended on it.**

It is NOT an XCUITest property. It is what happens whenever a layer reports what
it OBSERVED rather than what went wrong, and the observing layer is downstream of
the fault. The clearest instance below happened in plain `URLSession` code with
no UI involved at all. Across one evening, seven failures named the wrong thing:

| The failure said | The actual cause |
|---|---|
| "Operations group header should exist" | the menu tap was swallowed mid-render; the sidebar was fine |
| "The register should list CL-011" | the register was full; the code lives inside a composite label |
| "Button 'Operations' not hittable" | a system Save Password window was covering everything |
| "Propose deactivation should be tappable, nothing covering it" | row 11 of 30, below the fold, in a list the test never scrolled |
| "no Propose deactivation for CL-011" | the button was on every row; a container identifier had overwritten its own |
| `{"error":"Route not found"}` on a working route | the client INFERRED the HTTP verb and sent GET to a POST-only path |

Read every XCUITest failure as *"something before this did not happen"* before
reading it as *"the thing named is broken"*. Concretely:

- **Never tap on `waitForExistence` alone.** Existing and being hittable are
  different states, and a tap delivered during a render or an animation is
  silently dropped. Route every tap through one helper that waits for hittable,
  and then actually use that helper everywhere — including in the navigation
  code you wrote before you had it. A helper you wrote and then bypassed in the
  one function that needed it most is the commonest version of this.
- **Never exact-match a label you did not construct.** `staticTexts["CL-011"]`
  fails identically whether the row is missing, mislabelled, or merely rendered
  as `"CL-011 · All · low risk"`. Address by identifier, or match on CONTAINS.
- **Make the assertion print what IS on screen**, not only that the expected
  thing was absent.

The habit does not transfer by having it once. As the session that found all
three put it: it is not a property you have, it is something each assertion
either got or did not.

### "Not hittable" is at least THREE conditions, not one

The single most expensive assumption in this suite. An element that exists but is
not hittable is:

| Cause | Fix | Tell-tale |
|---|---|---|
| covered by a system window | dismiss from inside the wait (below) | `windows: 2`, a sheet or dialog is named |
| **below the fold** | scroll it into view before tapping | `sheets: none`, and the frame is off-screen |
| genuinely disabled | a real finding — do not work around it | element reports `isEnabled: false` |

All three produce the SAME assertion failure, and a helper that handles only the
first will fail the other two while confidently reporting an obstruction that is
not there. That happened twice in one evening in the same helper: once as a
system dialog, once as row 11 of 30 sitting below the fold in a list the test
never scrolled — the horizontal tab strip had scroll handling, the vertical list
did not, written by the same person an hour apart.

So `tapElement` must, in order: scroll into view, then clear any system window,
then wait for hittable. And the diagnostic must SAY WHICH — print the element's
frame, the scroll-view count, and the named sheets, with a line in words for the
below-the-fold case. Otherwise "covered" and "off screen" are indistinguishable
from the message, which is exactly what cost the extra run.

### The iOS "Save Password?" dialog — dismiss it from the WAIT, not after sign-in

After a successful sign-in, iOS may offer to save the password. It arrives in its
own window and covers the app, so **every element behind it reports as
non-hittable**.

**A one-shot dismissal after `Sign in` is NOT enough, and was the first version
of this advice.** The sheet does not reliably arrive inside any fixed window —
one observed instance landed more than ten seconds after sign-in, mid-navigation,
long after a 10s dismissal had given up. A one-shot dismissal with any timeout is
a race, and it lost three times in one evening.

Dismiss it from inside the hittability loop instead, so anything waiting to
become tappable also clears the dialog if it appears. Handled whenever it shows
up, rather than only when it is punctual:

```swift
private func dismissSavePasswordIfPresent(_ app: XCUIApplication) -> Bool {
    let notNow = app.buttons["Not Now"]
    guard notNow.exists && notNow.isHittable else { return false }
    notNow.tap()
    return true
}
```

Call it from `waitHittable`'s loop, beside the sleep.

**The failure signature is the real trap.** You see
`Failed to not hittable: Button ... label: 'Operations'` on an element plainly on
screen, which reads as a z-order or scrim bug in your own views. One run was
spent patching `allowsHitTesting(false)` onto a drawer scrim chasing exactly
that. **If several unrelated elements all report non-hittable at once, suspect a
system window before you suspect your layout** — the dialog never reports at the
dialog, it reports as whatever it happens to be covering.

Make the hittability failure NAME the obstruction: window count, system dialog
buttons, alerts, sheets. That diagnostic is what turned a guess ("probably the
Save Password sheet") into evidence (`sheets: Save Password?`, `windows: 2`) on
the very next occurrence.

### Do not poll `waitForExistence` in a hittability loop

`waitForExistence(timeout: 0.25)` returns INSTANTLY once the element exists, so a
loop around it busy-spins and starves the accessibility server — slowing the very
thing it is waiting for. Use a real sleep:

```swift
while Date() < deadline {
    if element.exists && element.isHittable { return true }
    Thread.sleep(forTimeInterval: 0.5)
}
```

### Invoke tests individually

Batching several `-only-testing:` flags into one `xcodebuild` makes them all fail
fast at the first navigation step, even on an idle machine. Cause unknown, not
guessed at. Individually each takes 22-28s and passes.

### A test filter matching the FILE name can match zero tests

The suite names inside a file often differ from the filename. Zero tests run
reads exactly like zero failures. Always report the actual count.

### Make failures say what IS on screen

A timeout on the way in and a genuinely wrong value fail the same assertion and
need opposite follow-up. Print the actual header, which states are visible, and
whether a spinner is up — not only that the expected string was absent.

Two corollaries worth copying:

- **Assert the control was live BEFORE the state you are testing.** In a
  stale-queue test, assert Approve IS offered before the row goes stale.
  Otherwise "no Approve button" reads identically whether the button was never
  enabled or was correctly withdrawn.
- **Guard destructive tests on their preconditions BEFORE the first write.** A
  test that proposes, writes, and only then fails to authenticate its second
  actor leaves real state behind and reports a UI fault. Check the precondition
  and skip, naming the missing config in the skip message.

### Never infer an HTTP verb

A helper that derives the method from the shape of the call —

```swift
request.httpMethod = body == nil && token != nil ? "GET" : "POST"   // WRONG
```

— sends `GET` to a POST-only endpoint the moment an action takes a token and no
payload. The server correctly answers "Route not found", so the error names the
NOUN when the verb was wrong, and you go looking at routing for a route you have
already watched work.

Pass the method explicitly at every call site. The inference reads as a sensible
convenience and produces an error pointing somewhere else entirely.

### A test that must WRITE to build its own precondition needs the path checked first

Most tests can guard on preconditions before the first write. One shape cannot:
a stale-state test has to CREATE the state it then invalidates, so its setup is
itself a write.

That test is the one that leaves debris when a later step fails, and it did —
twice, on the same test, on a shared environment. Structure it to verify the
whole path is reachable BEFORE writing anything: confirm the approve endpoint
answers, then propose. Otherwise every downstream bug costs a manual cleanup.

### A permissive assertion can absorb a real defect

`identifier OR fallback` is tempting when you want a test to survive across
commits. It also means the test passes when the identifier is MISSING, which is
the exact thing you added the identifier to guarantee.

This happened: a register test written as "match the identifier, or fall back to
BEGINSWITH on the label" passed green while the identifier branch was false the
whole time. The fallback absorbed a genuine bug — a container identifier that had
overwritten every button's — and it stayed hidden for an hour until a later test
needed one of those buttons. Asserting the identifier ALONE would have surfaced
it immediately.

If you need commit-portability, assert both explicitly and say which matched, or
gate the fallback on a known-old SHA. Do not let `||` hide which half is true.

### An identifier on a container can REPLACE its child's

SwiftUI collapses a container whose only accessible descendant is one element,
and the container's `accessibilityIdentifier` then overwrites the child's rather
than nesting above it. A row VStack containing a single Button will hand its
identifier to that button and silently erase the button's own.

Put identifiers on LEAVES — a `Text`, the `Button` itself. A leaf cannot swallow
a sibling's. `.accessibilityElement(children: .contain)` also fixes it, but only
helps someone who already knows the collapse exists.

### Loose on wording, strict on provenance

Pin the SHAPE of a message, not its exact text — a copy edit should not read as a
regression. But do assert it came from the server rather than from a generic
client string, because that is the property you actually care about.

### Confirm WHICH screen you photographed, not just that it looks right

A tab can render its PARENT's chrome. Opening Chat's "System admin" segment still
shows ChatListView's header; `ChatSystemAdminView`'s own scaffold, with its own
colour pair, is one level further in — reached by opening an admin row. A
screenshot taken at the tab is seamless, correct, and about a different screen
than the one under test.

Nothing in such an image announces the mistake. It is not blurry or empty; it is
a clean picture of the wrong subject, and it confirms whatever you already
believed. So before a render counts as evidence, name the thing that makes the
screen identifiable — the title text, the specific colour, an identifier — and
check the capture actually contains it. "It looked right" is not a location.

### An assertion true in BOTH outcomes is worse than no assertion

This shape appeared six times in one regression pass, and twice the thing under
test never ran at all while the test reported success:

- asserting an announcement's TITLE, which the feed card also shows, so it passes
  whether or not the detail ever opened
- "no error text on screen", which is true of the dashboard too, so it cannot
  tell an opened Calendar from a tap that went nowhere
- `firstMatch` on "Notifications", which the drawer also carries
- a `print` in the no-match branch, so a run where nothing matched exercised
  nothing and still went green

That last one is not a weak test, it is an ANTI-test: it occupies the space a
real one would fill and reports success from it, most confidently on exactly the
days something is broken enough that nothing matches. Any no-match or
could-not-reach branch is an `XCTFail`, never a `print`.

The general fix is to key on something **structurally present and semantically
specific** — present regardless of seed data, and incapable of appearing unless
the thing under test happened. A section header that only one screen renders
qualifies. A title shown on both the list and the detail does not.

Compute such markers at RUNTIME where they are time-dependent. A hardcoded
month heading passes all week and fails on the 1st for nothing, and a false
FAILURE teaches people to ignore a suite just as effectively as a false pass.

Two of these were found only by re-reading suites that were already green, after
the anti-test framing made "no error text" read as the same defect in different
clothes. Nothing fails to prompt that; you have to go back.

### A suite that passes once and lies afterwards

Completing a task is a one-way move, so a completion test passes for its author
and then fails forever with something that reads like a product defect — on a
suite whose whole purpose is telling those apart. Reset the fixture over the API
first.

Put the reset in a NAMED METHOD, not `setUp`: `setUp` runs before every test in
the class, so it would reset the state immediately before the read-back test
that exists to verify it — passing on run one, failing on run two, for a reason
with nothing to do with the app. Say so in a comment, or the next person moves
it back, reasonably, because `setUp` is where a reset belongs.

Then run the suite TWICE, so the reset path is exercised rather than intended.

### A zero from an instrument that cannot produce the event is not a finding

XCUITest's synthetic gestures do NOT trigger SwiftUI's `.refreshable` in this
app — no `swipeDown`, no velocity variant, no press-drag-and-hold. A run that
counts zero refresh requests therefore says nothing whatever about the refresh
path.

The move that turns this from a false report into a real result is a CONTROL:
run the same gesture against a screen already known to work. Zero on both means
the harness cannot generate the event; zero on one means the code is broken. One
of those is worth sending and the other would send someone rewriting a healthy
path — the most expensive kind of wrong answer, because it is confidently
actionable.

So before reporting an absence, ask what a working system would have looked like
through the same instrument. If the answer is "identical", you have measured your
tools. Say that plainly and name what would answer the question instead: a
counting proxy in front of the API distinguishes DELIVERED from CLIENT-HUNGUP,
which is the real distinction when the question is "was it cancelled or did it
never happen"; a temporary log line turns an unanswerable question into an
answerable one; and a human with a real finger beats both when the blocker is
that synthetic input is not real input.

### Pulling open an overscroll needs a press-drag-and-HOLD

A plain swipe springs back before a screenshot lands, so the gap you are trying
to photograph is gone by the time the capture runs. Hold at the bottom of the
drag and capture during the hold.

---

## Learnings this skill exists to encode

- **A project-named session is not a machine.** Match on hardware in the name, or ask.
- **Cross-session delivery can fail silently in both directions.** Reports sent may never arrive.
  The deadline for a reply from the Mac session is **20 minutes** from the message that asked for
  the compile result (`orchestrator/run-limits.md` section 2), counted from the send time, not
  judged by feel. When it passes with nothing received, treat the channel as dead: do not resend
  in a loop (one nudge at most, and only if something about the brief changed), tell the user
  plainly that nothing has been received and what the verdict stands at (`never compiled`, or
  `compile-checked only` if a type-check ran), and offer the fallback: they can run the four
  commands themselves with a `!` prefix and the output lands directly in the conversation.
- **Never write down a peer's result you have not received.** If the user asks whether it passed and
  nothing has arrived, the answer is "nothing has reached me", not a plausible summary.
- **Check the house pattern before flagging a risk.** Actor-isolation on an `@Observable` store looks
  alarming and is usually already settled elsewhere in the repo — `ChatStore` is `@MainActor` +
  `@Observable`, held as `@State private var store = ChatStore()`, with `nonisolated static` pure
  helpers. Matching it is correct; "fixing" it is not.
- **XcodeGen means new files need no project edit** (`sources: - path: Ritchies`), but `xcodegen`
  must run before building.
- **A test filter matching the FILENAME can match zero tests.** The suite names live inside the file
  and often differ from it. Zero tests run reads exactly like zero failures.
- **UIKit is a real import.** A file building `UIScrollView`/`UIImageView` that compiles only because
  PDFKit dragged UIKit in is one refactor away from breaking. Import it explicitly.
- **Screen control is not testing.** Clicking coordinates fails silently when it lands on the wrong
  element, so a mis-driven pass and a real pass are indistinguishable in the report. `simctl` for the
  device, XCUITest for the UI, screenshots for evidence only — and if an element cannot be addressed
  by name, add an accessibility identifier rather than reaching for the pointer.
- **When waiting on a deploy, check something that should ALREADY work.** A watch
  that only polls the endpoint it wants cannot tell "not deployed yet" from
  "service is down" — both are non-200, and it will sit there reporting progress
  about a dead service. Poll login (or any known-good route) alongside the thing
  you are waiting for. The wait is counted and ends at 10 minutes (`orchestrator/run-limits.md`
  section 2), then you report. This was found the hard way: a green deploy, a watch
  patiently waiting, and the whole API 503 for several minutes.
- **Deployment is not a merge.** A client feature calling a new endpoint is untestable until the API
  is actually deployed. Probe it: an existing route unauthenticated returns **401**, a route that
  isn't there returns **404**. That is the cheapest deploy check there is.
