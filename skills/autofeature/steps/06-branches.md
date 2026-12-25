## Step 6: Create the working copy

The build never happens in the folder the user is working in. It happens in a second working copy
of the repo (a git worktree) beside it, under `.claude-work/`, on its own feature branch. The user's
checkout, branch and uncommitted files are not touched at any point of the run.

```bash
af-worktree new [slug] --repo [repo path]
```

`af-worktree` is on the path with the plugin. It starts the branch `feature/[slug]` from
`origin/<base>` (the base from `af-detect`), links `node_modules` and ignored `.env` files from the
repo so nothing has to be installed again, keeps those links out of git, and copies the run's
papers (the brief, the checkpoints, `coordination.md`) across. Its last line is

```
af-worktree: READY path=<working copy> branch=feature/[slug] base=<sha> (origin/<base>)
```

`REUSED` in place of `READY` means a resumed run found its working copy: carry on in it.

**Uncommitted work in the repo.** `af-worktree` stops with exit code 3 and lists the files when the
repo has uncommitted or untracked files outside `.autofeature/`. Those files would not be in the
build, which starts from the base branch.

- **AUTOMATED:** build without them (run the same command again with `--leave-uncommitted`; the files
  stay where they are) and list them under Assumptions. Stop and ask only when one of them is code this
  feature has to change, because then the build would clash with it.
- **CHECKPOINT:** ask with `AskUserQuestion`: **Build without them** or **Stop** (the user commits them
  first).

Never commit, stash or move the user's files to get past it.

**Working in it.** The session stays where it started and works in the working copy by path:

- every Bash command starts with `cd <working copy> &&` (a `cd` on its own does not carry over to
  the next command)
- file tools take absolute paths inside the working copy
- every agent brief says `Repo: <working copy>` and `Branch: feature/[slug]`
- every brief for an agent that changes files adds: "Change files through Bash (a short Python or
  heredoc edit), not Edit or Write. The working copy is outside this session's folder, where those can
  wait for an approval that nobody sees." An agent stuck that way looks busy for hours.
- several agents at once each get their own scratch folder, named in the brief, or they write over
  each other's files

**Linked dependencies can be the wrong version.** `node_modules` is linked from the user's checkout,
which may be on an older branch. Before the first test run compare it with the lock file (for example
`npm ls --depth=0`). When they differ, remove the link (the link only) and install in the working copy.

Do not use `EnterWorktree` for this. A session moved into a working copy that way refuses to run
the repo's tests and builds (it cannot show they will not run git), for its agents as well.

Write the working copy path into the checkpoint and the brief (`worktree: <path>`). From here on
"the repo" in every step means the working copy, and `.autofeature/` means the one inside it.

**Cross-repo runs.** Each sibling in `.autofeature/coordination.md` gets its own working copy:
`af-worktree new [slug] --repo <sibling path>`. Record each path in `coordination.md`. A sibling
that stops on uncommitted work is handled the same way. In CHECKPOINT mode ask once per sibling:

> Sibling [name] has uncommitted work. Build without it, or skip [name] and handle it separately?

**Do not** `git checkout`, `git pull` or `git switch` in the user's checkout, here or later.
