# Finding the real cause of a failure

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
