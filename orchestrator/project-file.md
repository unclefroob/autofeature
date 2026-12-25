---
status: CUSTOM
purpose: The two files that carry facts from one run to the next. One belongs to the repo, one to the person.
---

# What a run knows before it starts

`af-context` prints both as a command loads, so nobody has to say these things again. A command whose main
file has no "Where things stand" block hands over to one that does. When neither is on the page, run
`af-context build <repo>`.

| | Project file | Owner file |
|---|---|---|
| Where | `<repo>/.autofeature/project.md`, committed | `~/.autofeature/owner.md` (or `AF_OWNER_FILE`), never in a repo |
| About | How this product runs and ships | How this person likes to work, on every product |
| Private things | **None.** The repo may be public | Account names, session names, private addresses |

**Order:** the request, then the project file, then the owner file, then the plugin settings, then the
defaults in the step files. Neither file can waive a question in `decisions.md` section 1.

**Agents do not see either file.** Every brief that starts an agent carries the lines that bear on its
job, copied word for word, under `Owner's rules:`. A rule about wording goes to whoever writes words,
a rule about deleting goes to everyone.

## Project file

Lines of `key: value`. `af-detect` reads them, so keep to one line each. Leave out what is not known.

```markdown
# Project file

product: shop
siblings: shop-web, shop-ios, ../admin/shop-console
dev-url: https://dev.shop.example.com
prod-url: https://shop.example.com
ios-scheme: Shop
ios-device: iPhone 17 Pro
android-avd: Pixel_9
test-logins: .autofeature/test-credentials.local

## Release
pr-base: main
merging-does: deploys the API to dev by itself
deploy: npm run deploy:dev
deploy-check: https://dev.shop.example.com/health
store: iOS goes to the session that builds iOS, then TestFlight
cards: move to "To test"
signins: gh, az
checks: none, run them here
hold: the first release of a new module

## Lessons
- 2026-01-15: the dev database is reset every night, so seed before testing
```

| Release key | What the release question does with it |
|---|---|
| `pr-base` | Where pull requests go. Beats detection. |
| `merging-does` | What a merge sets off by itself, so the question can say so. |
| `deploy` | The command that deploys, when a merge does not. Shown in full in the question before it is ever run. |
| `deploy-check` | An address that answers when the deploy is live. |
| `store` | How an app build reaches the store, and who makes it. |
| `cards` | Where the ticket goes afterwards. |
| `signins` | The tools that must be signed in, checked at the start by `af-signins`. |
| `checks` | What pull request checks mean here. "none" means a failing or missing check is not a blocker, and the tests are run on this machine. |
| `hold` | What is asked about separately, never folded into the one question. |

**Lessons** are dated lines about this repo that cost a run time and will cost the next one the same.

## Who writes the project file

The run does. A fact counts when the user had to supply it, or it took more than one try to find.

- **At ship (Step 10a),** add what this run learned: the scheme and device that worked, an address, a
  port, a trap. It goes into the pull request like any other change, so it is reviewed.
- **After a release (Step 10.7),** correct a `## Release` line that turned out wrong, in a small pull
  request of its own.
- Add or correct lines. Never remove a line the user wrote. Replace a lesson that turned out wrong.
- A correction from the user that is about how they like to work, on any product, is not a project
  fact. Offer to add it to the owner file, in their words, and add it only on a yes.

## Owner file

Plain sentences. A few keys are read by the plugin itself, one per line, near the top:

```markdown
# Owner

- mode: automated
- after-audit: fix
- agents-model: balanced
- designs: first
- repos: ~/dev, ~/work

## Sessions
- iOS builds and simulator: studio-mac, then laptop-mac if the first is busy or offline
- Staging deploys: the session called Deployer

## Rules
- Never delete files. Move them aside.
- Only stop processes the run started.

## Words
- Short and plain. No slogans. Nothing invented (reviews, numbers, "free").
- Screens are not walls of text. No badges or pills unless the design has them.
```

| Key | Values | Meaning |
|---|---|---|
| `mode` | `automated`, `checkpoint` | The mode when the request names none. |
| `after-audit` | `fix`, `ask` | `decisions.md` section 3. |
| `agents-model` | `economy`, `balanced`, `quality`, `fable` | The model profile when the request names none (`model-tiers.md`). |
| `designs` | `first`, `no` | In AUTOMATED mode, whether new screens are shown as designs, and approved, before they are built (Step 5). |
| `repos` | folders, comma separated | Where else to look for a sibling repo. |

**Sessions.** Work that needs another machine goes to the session named for that kind of work. When it
is busy or offline, try the next one named. Ask the user only when none answers. Send a session only
the kind of work it is named for, and never repeat a result it has not sent.

**Words** apply to everything a person will read: screens, replies, reports, pull requests, cards. A
repo's own voice file (`.autofeature/voice.md`) wins inside that product.
