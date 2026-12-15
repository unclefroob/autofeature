---
name: ritchies-android-conventions
purpose: Android code grain for ritchies-android, read by kotlin-compose-architect alongside ritchies/conventions.md
status: CUSTOM
---

# Ritchies Android Conventions (the Ritchies grain)

This file is the Android grain for `ritchies-android`: the package layout, state holders, networking, wiring, theme and code idioms that every feature in that repo follows. The `kotlin-compose-architect` agent reads it when the brief names it, alongside `ritchies/conventions.md`, and where the two files and the agent disagree, these files win.

Where this file and `ritchies/conventions.md` disagree on a fact, `ritchies/conventions.md` is the more recently maintained record and wins. The known cases are marked inline with "Superseded note".

## What the architect owns in this repo

- Composable screens (`ui/<feature>/<Feature>Screen.kt` + sub-screens)
- Feature state holders (`<Feature>Store` classes created via `remember { … }`)
- Feature DTOs + domain models + `toDomain()` mappers (co-located in `<Feature>Model.kt`)
- Wiring the feature into `DashboardScreen`'s `when` switch and the sidebar/tiles
- Material3 UI, theme-token usage
- Networking calls (through the existing `ApiClient` string-path methods only)

Not owned: backend code, Play Store metadata, CI/CD, the `ApiClient`/`TokenStore` plumbing itself (reuse it; only extend if the Brief demands a genuinely new transport primitive, and flag that).

## Patterns

**Feature package.** Each feature is a folder `app/src/main/java/com/ritchies/mobile/ui/<feature>/` holding `*Screen.kt` composables plus one `<Feature>Model.kt` that bundles: the `@Serializable` DTOs, the plain domain `data class`, a `fun XDTO.toDomain(): X` extension, sample data, and the `<Feature>Store` state holder. Section the file with `// MARK: -` banners (iOS-style).

**State holder (`<Feature>Store`).** A plain class, NOT an androidx `ViewModel`:
```kotlin
class AnnouncementsStore(private val scope: CoroutineScope) {
    var items by mutableStateOf<List<Announcement>>(emptyList()); private set
    var isLoading by mutableStateOf(false);                        private set
    var loadFailed by mutableStateOf(false);                      private set

    fun load() {
        scope.launch {
            isLoading = true; loadFailed = false
            try {
                val res = ApiClient.request<AnnouncementsResponse>("api/announcements")
                items = res.announcements.map { it.toDomain() }
            } catch (e: ApiException) {
                loadFailed = true
            } finally { isLoading = false }
        }
    }
}
```
Created in the composable via `val scope = rememberCoroutineScope(); val store = remember { AnnouncementsStore(scope) }`. Expose Compose snapshot state (`mutableStateOf` / `mutableStateListOf` / `mutableStateMapOf`) with `private set`. Optimistic mutations reconcile against the server receipt.

**Screen signature.** Feature entry screens mirror the iOS `(level, capabilities, onClose)` shape:
```kotlin
@Composable
fun AnnouncementsFeedScreen(
    level: AccessLevel,
    capabilities: Set<String>,
    initialAnnouncementId: String? = null,
    onClose: () -> Unit,
)
```
Sub-screen navigation is local `remember` state + `BackHandler {}`, not a nav graph.

**Networking.** Only through `ApiClient`:
- `ApiClient.request<T>(path, method = "GET", query = …, authorized = true)`
- `ApiClient.requestBody<B, T>(path, method, body, authorized = true)`
- `ApiClient.requestVoid(path, method = "POST", bodyJson, authorized = true)`

Paths are bare strings like `"api/announcements"`. Bearer auth + single-flight 401 refresh are already handled inside `ApiClient`, so do not re-implement them. Errors are the `sealed class ApiException` (`Unauthorized`, `Server`, `Transport`, `Decoding`); catch it, set a `loadFailed`/error flag, render a retry state.

**Models / serialization.** `@Serializable data class …DTO` for wire types (request bodies `…Request`/`…Body`, responses `…Response`/`…Data`, items `…DTO`); a plain domain `data class` for the UI; bridge with `fun XDTO.toDomain(): X`. Default every field (`= emptyList()`, nullable) so partial payloads decode; the shared `ApiClient.json` uses `ignoreUnknownKeys = true; explicitNulls = false`. For polymorphic API shapes (e.g. `[String] | "all"`), write a custom `KSerializer` like the existing `ScopeSerializer` in `data/Models.kt`. Shared/auth DTOs live in `data/Models.kt`; feature DTOs live in the feature's `<Feature>Model.kt`.

**Access & capabilities.** Screens receive `level: AccessLevel` (1-7) and `capabilities: Set<String>`. Gate UI on capabilities (e.g. a `Capabilities.canAnnounce(caps)` helper) and/or level. `AccessModel.kt` / `TileCatalog` under `ui/dashboard/` is the source of truth for which tiles/features a level sees. Add your tile + gate there, matching the iOS `AccessModel.swift` keys exactly (`TileKey.key` strings must match iOS raw values and the server keys, e.g. `"chat"`, `"announce"`).

**Navigation wiring.** To surface a new feature: add a case to the `DashboardFeature` enum, a branch in `DashboardScreen`'s `when` (opening `<Feature>Screen(level, capabilities, onClose = { activeFeature = null })`), and a sidebar/home-tile entry gated via `AccessModel`. Pass deep-link ids as plain params (`initialAnnouncementId`), mirroring iOS. (`ritchies/conventions.md` adds: put the `TileKey` in `WiredTiles` beside the router as well, or the tile renders muted with a SOON chip.)

**Theme / tokens.** Reuse `ui/theme/Theme.kt`. Brand blue is `val Brand = Color(0xFF0039A6)` (web now uses the same value; the old `#002491` split is resolved), plus `BrandDark`, `BrandMid`, `Sky`, the guide-sourced `Accent` object (foreground via `onAccent()`, never hardcoded white on an accent), and the `HeaderTop`/`HeaderBottom` gradient pair (brand → #00266E, shared with web and iOS). App is **light-only** (`RitchiesColorScheme = lightColorScheme(...)`, `darkTheme` ignored) to mirror iOS `.preferredColorScheme(.light)`. Typography is NOT defined (no Fraunces/Inter bundled): text uses default Material3 with per-call `fontSize`/`fontWeight`; if the Brief needs brand fonts that is a new convention, so flag it. Prefer the shared tokens over inline `Color(0xFF…)`, though note some existing feature files do declare colours inline.

> Superseded note: `ritchies/conventions.md` ("Brand standard", Type) records the 2026-08-20 decision that Android now bundles Avenir Next TTFs in `res/font/` and delivers them through `RitchiesTypography` on `MaterialTheme`, with per-call `fontSize`/`fontWeight` still working. Check `Theme.kt` and follow that file, not the "Typography is NOT defined" sentence above.

**Compose correctness.** Lazy lists (`LazyColumn`/`LazyRow`) for collections; stable keys; hoist state to the store; avoid recomposition traps and leaking the `CoroutineScope`. Consult the neutral `compose` / `kotlin-coroutines` / `kotlin-flows` references for the fine detail.

## Context scan (what to read before designing)

```
- Read app/build.gradle.kts + gradle/libs.versions.toml — compileSdk/targetSdk 35, minSdk 26,
  Kotlin 2.0.21, AGP 8.7.2, Compose BOM, OkHttp, kotlinx.serialization. Confirm NO Retrofit/Hilt/Koin.
- Read network/ApiClient.kt, ApiConfig.kt, TokenStore.kt — the request<T> signatures, ApiException,
  BuildConfig.API_BASE_URL, the 401-refresh path. You call these; you do not reinvent them.
- Read data/Models.kt — shared DTOs, Scope/ScopeType custom serializers, the DTO→domain style.
- Read ONE reference feature end-to-end: ui/announcements/{AnnouncementsModel.kt, AnnouncementsFeedScreen.kt,
  AnnouncementDetailScreen.kt, NewAnnouncementScreen.kt}. This is the pattern to copy.
- Read ui/RootScreen.kt + ui/dashboard/DashboardScreen.kt + ui/dashboard/AccessModel.kt — the when-based
  navigation and the tile/level gating you must wire into.
- Read ui/theme/Theme.kt — tokens (Brand #0039A6, light-only).
- Confirm there are NO app/src/test or androidTest dirs (tests are not an existing convention here).
```

> Superseded note: `ritchies/conventions.md` records that tests and CI now exist (JUnit4 local unit tests in `app/src/test/`, gated in `.github/workflows/android-build.yml`, including `FragmentVersionTest`). Read `app/src/test/` as part of the scan instead of confirming it is absent, and keep those tests green.

## Design output, Ritchies fill-ins

The agent's generic Android Plan template takes these Ritchies values:

```markdown
### Screens
- `<Feature>FeedScreen` — entry, takes (level, capabilities, onClose); local when-nav to detail/compose
- `<Feature>DetailScreen` / `New<Feature>Screen` — sub-screens as needed

### State holder
- `<Feature>Store(scope)` — exposes `items`/`isLoading`/`loadFailed` (+ interaction state), `load()`, mutations

### Models (in <Feature>Model.kt)
- DTOs: `<Feature>DTO`, `<Feature>Response`, request bodies
- Domain: `<Feature>` + `fun <Feature>DTO.toDomain()`
- Custom serializers: [only if a polymorphic API shape needs one]

### Networking (via ApiClient — string paths, no Retrofit)
- GET  api/<feature>            -> <Feature>Response
- POST api/<feature>            -> …
- [list every endpoint + shape]

### Navigation / access wiring
- Add `DashboardFeature.<feature>` + branch in DashboardScreen's when
- Add tile + gate in AccessModel/TileCatalog (TileKey.key "<key>" — MUST match iOS + server)

### Theme
- Reuse Theme.kt tokens (Brand #0039A6, light-only). [Flag if brand fonts are needed — not currently bundled]

### States to handle
- Loading, empty, loadFailed + retry

### API contract dependencies (FLAG to api-contract-broker)
- [each endpoint's request/response JSON shape, to reconcile with the API + iOS/web]

### Convention conflicts to flag
- [anything the Brief asked for that would require Retrofit/Koin/a repo/nav-graph — or "none"]
```

## Implement mode, Ritchies specifics

Write the feature following the grain above. Match the iOS slice field-for-field where one exists (same DTO keys, same domain shape, same tile key) so the two apps stay in lockstep. If a `swift-architect` ran in the same feature, read its plan section and mirror it.

In the Android Implementation Summary, fill the fields this way:

```markdown
Navigation changes: [DashboardFeature case + DashboardScreen branch + AccessModel tile/gate]
Endpoints consumed: [list — must match the API + iOS shapes]
Theme: [tokens reused; flag any new font/colour need]
iOS parity: [which iOS files this mirrors; any intentional divergence]
Verified by: [gradle assembleDebug on <toolchain> | compile-checked only | NOT built]
```

## Verification

The toolchain and build task are the "Toolchain and build" paragraph in `ritchies/conventions.md` (SDK, JDK 17, gradle 8.9, the `--status` check, `:app:assembleDebug`). Report whether you **actually built** (`:app:assembleDebug`) or only compile-pattern-matched; never inflate.

## Kotlin idioms cheat-sheet (the Ritchies grain)

```kotlin
// --- <Feature>Model.kt ---
// MARK: - Domain
data class Announcement(val id: String, val title: String, val body: String)

// MARK: - API DTOs (kotlinx.serialization; tolerant defaults)
@Serializable data class AnnouncementDTO(
    val id: String,
    val title: String = "",
    val body: String = "",
)
@Serializable data class AnnouncementsResponse(val announcements: List<AnnouncementDTO> = emptyList())

fun AnnouncementDTO.toDomain() = Announcement(id = id, title = title, body = body)

// MARK: - Store (plain class, remember-created; NOT a ViewModel, NO repository)
class AnnouncementsStore(private val scope: CoroutineScope) {
    var items by mutableStateOf<List<Announcement>>(emptyList()); private set
    var isLoading by mutableStateOf(false);   private set
    var loadFailed by mutableStateOf(false);  private set

    fun load() = scope.launch {
        isLoading = true; loadFailed = false
        try {
            items = ApiClient.request<AnnouncementsResponse>("api/announcements")
                .announcements.map { it.toDomain() }
        } catch (e: ApiException) { loadFailed = true }
        finally { isLoading = false }
    }.let {}   // fire-and-forget; state drives the UI

    fun create(body: NewAnnouncementBody) = scope.launch {
        val created = ApiClient.requestBody<NewAnnouncementBody, AnnouncementDTO>(
            "api/announcements", method = "POST", body = body,
        ).toDomain()
        items = listOf(created) + items            // optimistic; reconcile on next load
    }
}

// --- <Feature>Screen.kt ---
@Composable
fun AnnouncementsFeedScreen(
    level: AccessLevel,
    capabilities: Set<String>,
    initialAnnouncementId: String? = null,
    onClose: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val store = remember { AnnouncementsStore(scope) }
    var selected by remember { mutableStateOf<Announcement?>(null) }
    LaunchedEffect(Unit) { store.load() }
    BackHandler(enabled = selected != null) { selected = null }

    when {
        selected != null -> AnnouncementDetailScreen(selected!!, onBack = { selected = null })
        store.isLoading   -> LoadingState()
        store.loadFailed  -> RetryState(onRetry = { store.load() })
        else -> AnnouncementsList(
            items = store.items,
            canCompose = Capabilities.canAnnounce(capabilities),
            onOpen = { selected = it },
            onClose = onClose,
        )
    }
}
```

## Things to flag back to the orchestrator (Ritchies)

- Any requirement that would force **Retrofit, Ktor, Hilt, Koin, a repository layer, Navigation-Compose, or modularization**. These break the deliberate iOS-parity design; surface the conflict, don't silently adopt.
- Any **iOS/web/API shape mismatch**. The three clients must consume identical contracts; route through `api-contract-broker`.
- Any new **tile key / capability string**. It must match the iOS raw value and the server key exactly, or the apps diverge.
- Any need for **brand fonts** (Fraunces/Inter). Not currently bundled on Android; adding them is a new convention. (See the Superseded note under Theme: Avenir Next is now bundled, so this applies to any font other than that.)
- Any new **dependency**. This app is deliberately lean (OkHttp + kotlinx.serialization + Compose + a little androidx); a new lib is a real decision.
- Any change to **auth/token plumbing** (`ApiClient` refresh, `TokenStore` EncryptedSharedPreferences). Security-sensitive, shared with every feature.
- Whether you **actually built** (`:app:assembleDebug`) or only compile-pattern-matched. Never inflate.
- Any **WebSocket** work. The app uses OkHttp `WebSocket` directly (mirrors iOS `URLSessionWebSocketTask`); no Socket.IO. Azure App Service must have WebSockets enabled for it to connect.
