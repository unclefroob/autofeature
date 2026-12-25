## Override — Step 6: branches

Create a working copy on the same feature branch in the API repo and in each **chosen** client repo, off each repo's `main`, the way Step 6 of the autofeature pipeline does (`skills/autofeature/steps/06-branches.md`): `af-worktree new <slug> --repo <repo path> --base main`, one per repo, with the same uncommitted-work question, working in each by path. The user's checkouts stay on whatever they were on. Coordinate the ship (Step 10b of the autofeature pipeline, `skills/autofeature/steps/10-ship.md`) across exactly those repos.

**`main` is not a resting place in this platform — it is a deploy trigger, and what it triggers differs per repo.** Know which one you are about to pull before you merge anything:

| Repo | Merging to `main` does | So merge when |
|---|---|---|
| `ritchies-platform-api` | **Auto-deploys to the dev App Service.** | The API is ready to be live on dev. This is usually what you want — clients cannot be tested against endpoints that are not deployed. |
| `ritchies-platform-web` | **Auto-deploys the Static Web App.** | Same. |
| `ritchies-mobile` (iOS) | **Kicks off an App Store Connect build.** | ⚠️ **ONLY when you actually intend to cut a build for App Store Connect.** Never as routine tidying-up at the end of a feature. |
| `ritchies-android` | Nothing automatic today. | Anytime. |
| `ritchies-recruitment-api` | Nothing automatic yet (two App Services, hand-deployed for now). | Anytime. |
| `ritchies-careers-web` | Nothing automatic yet. | Anytime. |

**iOS therefore does NOT follow the other repos' ship step.** Land the work on the feature branch, open the PR, and **leave it open**. Say so in the PR body and in the report: *"iOS is on `feature/<slug>` and deliberately not merged — merging `main` starts an App Store Connect build, so that merge is a release decision, not a ship step."*

Ask the user explicitly when a release is intended, and merge iOS only on a clear yes. An unwanted build is not catastrophic, but it burns pipeline time, produces a build number nobody asked for, and quietly turns "we finished a ticket" into "we cut a release" — a claim the rest of the team will act on.

The iOS pipeline is **`.github/workflows/ios-release.yml` in `ritchies-mobile`**: on every push to `main` a GitHub macOS runner regenerates the project with xcodegen, archives and signs an `.ipa`, and uploads it to **TestFlight** via App Store Connect. No Xcode Cloud, no fastlane. It deliberately does NOT run the unit tests — macOS runner minutes bill at ten times the Linux rate — so a merge ships whatever is on main without a test gate. Run `RitchiesTests` before merging, never after.

**Verify this by reading the repo, not by listing a directory from memory.** `ls .github/workflows` in the wrong working directory returns "No such file", which looks exactly like "there is no pipeline" and is how this was previously recorded backwards. Use `git ls-tree -r origin/main --name-only | grep github` after a `git fetch`, or `gh workflow list`; a stale `origin/main` ref will also lie to you.

**Before reusing a branch name, check it isn't a stale leftover.** The client repos often already have `feature/<slug>` pointing at a commit *older* than `main`. `af-worktree` uses an existing branch as it is and prints how many commits it is ahead. Before running it, in each repo run `git rev-list --count main..<branch>`; `0` means it carries nothing, so `git branch -f <branch> main` (allowed only while no working copy has that branch out). Never `git checkout` in the user's checkout to get onto it.

**The release question (Step 10.7 of the pipeline) reads this table.** One yes covers the repos whose merge
is routine. The iOS merge is always asked about on its own, because it starts a store build. A repo's own
project file (`.autofeature/project.md`) wins over this table where the two differ.
