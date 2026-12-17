## Override — Step 5b: which architects, and the API-first + client-picker flow

**The API is always in scope and is scaffolded first** so its contract is the single source of truth. After the planner returns:

1. **Design the API slice first.** Spawn `express-mongo-architect` (+ `mongo-data-modeler` if there's real schema work) against `ritchies-platform-api`, in `design` mode. Feed it the Brief, the Plan, and the API section of `ritchies/conventions.md`. It appends its plan (models, **services**, controllers, routes, `/api/<domain>` endpoint shapes, capabilities) to the Feature Brief. **Enforce the required layering** from the conventions doc, overriding the architect's default "mirror the nearest controller" (several older controllers inline their logic and must not be copied):
   - **route → controller → service → model**, where the **service** (`src/services/<domain>Service.ts`) holds ALL business logic as an HTTP-agnostic function module (matching the `chat/service.ts` / `auth/resolver.ts` style — exported `async function`s, not a class), and the **controller** is thin (zod parse → resolve access → call service → shape response → `next`).
   - **Reuse before building:** the architect must first grep `src/services/`, `src/auth/`, `src/chat/` and REUSE existing services (`resolveAccess`/`can`/`summarizeAccess`, `recordAudit`/`commitCatalogChange`, `chat/service`, `membership`, `reads`, `hub`, `authTokens`, `teamMembership`) rather than re-implementing. Its design section must name which existing services it reuses.
   - **Extract shared logic:** anything used by 2+ domains goes into a reusable `src/services/*` module (e.g. a shared `format.ts` for the `initialsOf`/`relativeTime` helpers currently duplicated between `announcementsController` and `chat/service.ts`) — never a third copy.
   - Plan **two test layers**: fast `services/__tests__/<domain>Service.test.ts` unit tests for the logic, plus the supertest `controllers/__tests__/<domain>.routes.test.ts` for wiring + auth.

2. **Freeze the contract.** Run `api-contract-broker` (Step 5c of the autofeature pipeline, `skills/autofeature/steps/05-planning.md`) over the API design so the endpoint request/response JSON shapes and capability/tile-key strings are pinned before any client is designed. Every client consumes these verbatim.

3. **Ask which clients to build.** Use `AskUserQuestion` (multiSelect) — "Which clients should this feature ship to?" with options **Web**, **iOS**, **Android** (none preselected; the user picks). If the feature is obviously client-specific from the prompt, still confirm. Record the choice in the Brief.

4. **Design the chosen clients in parallel** against the frozen contract, each in `design` mode, each fed the matching section of `ritchies/conventions.md`:
   | Client picked | Architect | Repo |
   |---|---|---|
   | Web | `react-architect` | `ritchies-platform-web` |
   | iOS | `swift-architect` | `ritchies-mobile` |
   | Android | `kotlin-compose-architect` | `ritchies-android` |
   | Careers (public) | `react-architect` | `ritchies-careers-web` |

   **For a recruitment feature the client picker is Web and/or Careers only** — do not offer iOS or Android, and say why if asked. "Web" there means the Recruitment module inside `ritchies-platform-web` (the CRM and Administration), and "Careers" means the public careers site and applicant portal. They consume DIFFERENT surfaces of the same API (`internalApp` and `publicApp`) and must not share an axios instance or a token store: one carries a platform employee token, the other an applicant token issued by the recruitment API.

   Dispatch exactly like the base command: spawn the architect by name (`subagent_type: "autofeature:<architect>"`, `model:` per `orchestrator/model-tiers.md`, `sonnet` when the Model Plan gives no other), pass Brief path + Plan + repo root + "`api-contract-broker` active" + the conventions doc + **the Design Flow Map path + screenshots dir** (from Step 1.5, when a design was ingested). Tell each one to build the Flow Map's `## Agreed build` (Step 1.6), not the literal mockup: REUSE elements are linked to and never rebuilt, EXTEND elements change the existing file in its existing shape, and the screenshots show intent and content. Send all chosen-client spawns in **one message** for parallelism. The `kotlin-compose-architect` serves every Kotlin repo and carries no Ritchies rules of its own, so for Android always give it the path to `${CLAUDE_PLUGIN_ROOT}/ritchies/conventions.md` (resolved to the literal path) and tell it to follow the Android section and the "Android architecture rules" section in full. Also give any agent that runs builds or servers the full path `${CLAUDE_PLUGIN_ROOT}/orchestrator/run-limits.md` and tell it to follow that file. An agent working inside an app repo cannot find it by a relative path.

**Parity rule:** when both iOS and Android are picked, tell each architect to mirror the other field-for-field (identical DTO keys, domain shapes, tile keys, capability strings). When both are built, they must consume the same contract the web client does.
