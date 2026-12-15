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
- **The UI-test lessons.** When you write or fix a UI test, load the skill `autofeature:ios-ui-test-lessons` first and read the lesson that matches the failure.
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
