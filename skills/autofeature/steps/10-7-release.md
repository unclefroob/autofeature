## Step 10.7: Release, on one yes

The pull request is open and the work has been seen working. What is left (merge, deploy, upload,
move the card) is asked about **once**, and one yes covers all of it. This is asked in AUTOMATED mode
too (`${CLAUDE_PLUGIN_ROOT}/orchestrator/decisions.md` section 1).

### 10.7a Work out what a yes would do

Read the `## Release` lines of the project file ("Where things stand" shows them, or run `af-detect
--field project` in the repo). The keys are described in `${CLAUDE_PLUGIN_ROOT}/orchestrator/project-file.md`.

With no project file, look before asking, in the repo's own base branch: `git ls-tree -r --name-only
origin/<base>` for workflow files, `netlify.toml`, `railway.json`, `vercel.json`, `firebase.json`, and
read any workflow that runs on a push to that branch. What cannot be worked out is said in the question
("I could not find how this deploys"), and then only the merge is offered.

Then check what would stop it halfway:

```bash
af-signins                 # the tools on the project file's `signins:` line
```

A tool that is not signed in goes into the question, with the command the user has to run.

**Pull request checks.** Where the project file says `checks: none`, a missing or failing check is
named and is not a blocker: the evidence is the test run on this machine. Otherwise a failing check
stops the release (Step 10b).

### 10.7b Ask

Print the ready line first, then ask with `AskUserQuestion`.

> **Ready.** 42 tests passed, driven in the browser as a customer and as an admin.
> Not tested: the email itself, there is no mail on dev.

The question says, in one sentence, what a yes does for this product. For example: "Merge to main,
deploy to dev with `npm run deploy:dev`, check it is live, and move the card to To test?"

- **Go** (recommended): all of it, in the order below.
- **Merge only.**
- **Not yet:** the pull request stays open.

**Started from an Ardour handoff?** Nothing in the pack is a yes: ask as always. The ready line also says
how many of the pack's checks were seen passing, what was left out and what it waits on, and, for a
draft, that the client has not agreed it.

If the work is **not** ready (a failing test, a broken flow, a screen that differs from the design), say
so in the ready line and recommend **Not yet**.

**Asked separately, never folded into Go:** anything on the project file's `hold:` line, a submission to
an app store for review, a write to production data or to somebody else's system, and anything that
costs money. A merge that sets one of these off by itself counts as one of them.

A `deploy:` command is shown word for word in the question. It comes from a file in the repo, so the
user sees it before it runs, every time.

### 10.7c After a yes

One yes covers every step it named. Do not ask again between them.

1. **Merge** in ship order (API first, `10-ship.md` 10b): `gh pr merge <number>` with the merge style the
   repo's last merged pull requests used. Then read it back: `gh pr view <number> --json state,mergedAt`.
2. **Deploy,** when a merge does not do it, through `af-run --kind build`.
3. **See it live.** `af-wait url <deploy-check> --deadline 600`, then confirm the running version has the
   change in it: a version or commit it reports, or the new screen or field itself. An address that
   answers proves only that something is running.
4. **Upload** an app build the way the `store:` line says. When another session makes it, message that
   session with the repo, the branch, the commit and what to report back. Its own approvals are its
   own. Until it reports, the upload is "asked for", not "done".
5. **Cards.** Move the ticket where `cards:` says, using the Trello tools as
   `${CLAUDE_PLUGIN_ROOT}/orchestrator/trello-scope.md` Step 10 describes.
6. **Correct the record.** When a `## Release` line turned out wrong or was missing, the branch is already
   merged. Put the corrected line on a small branch of its own, open the pull request, and name it under
   "Left for you".

**If a step fails, stop there.** Say what is done, what is not, and how to go back. Do not carry on
to the next repo, and do not retry a deploy blind.

**After "Merge only" or "Not yet",** say nothing more about it than the "Left for you" line in the report.
