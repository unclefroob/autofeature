## Step 11: Cleanup Checkpoint

In the working copy:

```bash
cat >> .autofeature/checkpoints/$(ls -t .autofeature/checkpoints/ | head -1) << 'EOF'

### Completed
PR(s): [URLs]
Release: [merged / deployed / uploaded, or "not yet"]
Status: SHIPPED
EOF
```

Write `Status: SHIPPED` only when the release is finished. After "Merge only" or "Not yet", write these two lines in
its place, so that "release it" tomorrow finds the run and goes straight to that step:

```
next_step: 10.7
Status: WAITING FOR RELEASE
```

**Stop what the run started.** `af-serve list --mine` shows every server, emulator or simulator this
session started and has not stopped. Stop them with `af-serve stop --mine`. Anything started with
`--keep` (or `CLAUDE_KEEP_ALIVE=1`) is left running and named in the final output. The plugin also
stops a session's leftovers when an agent or the session ends, but the run does not rely on it.

**Build output.** A native build leaves gigabytes. Give the whole run **one** build folder (`xcodebuild
-derivedDataPath <working copy>/.build-output`, one Gradle build folder) and remove that folder and any
simulator or test copy the run itself made. Only what this run made. Where the owner file says never to
delete, leave it and give its path and size in the report.

**Working copies.** The run's working copy stays while its branch has an open pull request. List them:

```bash
af-worktree list --repo [repo path]
```

For each one whose branch is already merged (`gh pr view <branch> --json state` says `MERGED`),
offer to remove it with `af-worktree remove <slug> --repo [repo path]`. That copies the run's
checkpoints back to the repo, never forces, and keeps the branch. Ask with `AskUserQuestion`; in
AUTOMATED mode list them in the final output and leave them.
