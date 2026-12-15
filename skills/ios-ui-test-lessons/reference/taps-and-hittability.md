# Taps, hittability and gestures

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

### An identifier on a container can REPLACE its child's

SwiftUI collapses a container whose only accessible descendant is one element,
and the container's `accessibilityIdentifier` then overwrites the child's rather
than nesting above it. A row VStack containing a single Button will hand its
identifier to that button and silently erase the button's own.

Put identifiers on LEAVES — a `Text`, the `Button` itself. A leaf cannot swallow
a sibling's. `.accessibilityElement(children: .contain)` also fixes it, but only
helps someone who already knows the collapse exists.

### Pulling open an overscroll needs a press-drag-and-HOLD

A plain swipe springs back before a screenshot lands, so the gap you are trying
to photograph is gone by the time the capture runs. Hold at the bottom of the
drag and capture during the hold.
