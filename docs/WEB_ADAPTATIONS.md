# Mobile Maia web adaptation register

Absolute user constraint: Android app repositories are read-only. Do not edit,
commit, push or release Android app code. All browser transformations belong in
this website repository and disposable task-owned web-build copies.

This is the continuing maintenance reference for differences between the Android
app and the browser/PWA. Update this register in the same change as an adapter,
behavior difference, or app-source upgrade. Dated verification reports are
evidence; this file describes the current architecture and upgrade contract.

## Sources of truth

- App UI/domain source: Stable 2.8.0 (`v2.8.0`, version `2.8.0+87`),
  [`696ade1f61c58e228ad8d079f9174b59d740bf81`](https://github.com/Dash1971/maia-chess-android/tree/696ade1f61c58e228ad8d079f9174b59d740bf81).
  `tools/prepare_browser_app.py` owns the source pin; the Pages workflow checks out
  that exact commit. Change both together when upgrading.
- Compiler: Flutter 3.47.8, revision
  `737ba8f885dc774b53b442759999a312c9461e4e`, pinned in
  `tools/build_browser_app.py` and the workflow.
- Transformation: `tools/prepare_browser_app.py` exports the app read-only and
  applies exact source-fragment replacements to a disposable build copy.
  `browser-app/platform/` and `site/play/native/` implement browser boundaries.
  No independent JavaScript chess UI, rules engine, encoder or sampler is maintained.
- Deployed `/play/app/source.json` records the app/website/compiler source,
  changed platform-boundary files, and hashes of canonical UI/logic files.
  Source maps are published with the generated bundle.

## Bring these features over from the app

Use the app's actual widgets, wording/translations, chess rules, legal moves,
drag/tap behavior, highlights, board/piece preferences, premoves, clocks, rating
controls, sampling/history settings, PGN/FEN/variation logic, analysis engine rows,
review classification/graphs, session/history formats, and diagnostics logic.
Do not recreate or separately redesign those features for the browser.

Native fixes and new UI/features should enter through an intentional source-pin
upgrade. An Android-only platform implementation is a dependency to adapt, not
a reason to silently omit its user-facing feature. Electronic-board support remains excluded; board scanning uses the browser adapter in W17.

## Intentional web adaptations

| ID | Difference and reason | Implementation / upgrade attention |
| --- | --- | --- |
| W01 | Maia defaults to the historical 5M model on single-threaded CPU WASM; the 79M browser option and `?model=79m` override are disabled because its GitHub source URL serves an LFS object and browser fetches consume the account bandwidth. Only the WebKit JavaScript fallback uses the smaller 5M CPU runtime, built from the same pinned ORT 1.31.1 source with threads/shared memory removed, only its ONNX operators, and a 256 MiB binary/loader memory ceiling. The former JS-only shared-memory cap did not resolve the reported iOS 16 crash. Model bytes, canonical encoding/sampling and policy/value heads are unchanged; no calibration/strength claim. | `native/maia-compat-worker.mjs`, generated `/play/maia-cpu.json`, `browser-app/runtime/maia5m-cpu.json`, `maia5m-ops.config`; `tools/build_maia_cpu_runtime.py` pins source/SDK/build flags and `prepare_maia_cpu.py` verifies package hashes. Runtime binaries stay in a website-only release and generated deployment, never Git. Every app build retains standard memory/parity gates and separately inspects compatibility Wasm memory types and compares all 4,352 policy/3 value outputs on 16 runs against upstream plus native fixtures (`tools/test_maia_cpu.mjs`). Android/Chromium and every Flutter Wasm client retain the existing standard adapter/worker and 256 MiB 5M loader; the 79M research fixture remains archival, but is not a live browser download. `platform-entry.mjs` routes using the compiler reported by the app plus WebKit UA, explicitly excluding Android/Chromium. Hash guards and dispatch tests in `tools/test_runtime_routing.mjs` protect the standard path. The standard inference body remains hash-verified after excluding the explicit storage-only additions in W04; its worker and CPU loader remain byte-identical. The verified Stockfish download helper is exported for reuse. Rebuild the reduced runtime when changing model/operators/ORT; desktop success is not physical iOS acceptance. |
| W02 | Begin preparing Maia when Start game is pressed, overlapping download/session creation with setup and the human's first move. No synthetic prediction or automatic model download on a site visit. Only in the WebKit JavaScript fallback, a main-thread controller owns initialization, inference and cancellation: 20 s startup, 30 s download idle/180 s total, 45 s 5M session/inference deadlines, and 10 s failure cooldown. Heartbeats never extend work deadlines. | Guarded `startGame` addition in `game_controller_commands.dart`; `native/maia-client.mjs` shares preparation across requests and rejects both initialization and predictions on release/failure. Old messages/config completions cannot affect a new worker. Scanning additionally releases Maia before photo preparation to avoid overlapping engine heaps; the app prepares it again on normal game/analysis use. Retain canonical 30 s background release and 90 s queue timeout; validate new-game/resume/reset/retry/background semantics. `tools/test_maia_client.mjs` exercises cancellation, stale attempts, real byte progress and blocked-worker deadlines. |
| W03 | Stockfish uses verified Stockfish.js 19 Lite, single-threaded, instead of native multistockfish/full network. App UCI scheduling, MultiPV, scores and engine-row/review UI remain shared. | `browser-app/platform/stockfish.dart`, `native/platform.mjs`, `stockfish.json`, local GPL worker. Review native wrapper API and UCI changes; test cancellation/stale replies and actual review. |
| W04 | Keep the existing `mobile-maia-app-v1` IndexedDB file store, virtual paths and version-1 envelopes. Do **not** copy Android 2.8's SQLite implementation or bulk-migrate games. The owner confirmed on 12 December that Android's storage technology is not a web parity requirement. Use 2.8's unchanged Recent UI, history/tree conversion, filters, PGN parsing/fingerprints and active-game lifecycle with browser persistence/query methods. PGN identity matching accepts both 5M browser and 79M native exports so web games reimport with the correct player side/rating. Read legacy `.previous` checkpoints; retain unknown-format/corrupt files; block overwriting newer generations. Saves rotate a readable backup atomically; collection imports/deletions use one IDB transaction, with mirror changes only after commit. | `tools/prepare_browser_sessions.py` checks the complete pinned repository hash before replacing storage methods with `browser-app/platform/session_store.part`; no SQL emulator or SQLite Wasm. `io.dart` covers UTF-8/binary reads, append, temp PGN exports and durability. `native/platform.mjs` adds atomic batch, reload and close methods only. `native/storage-2.8.mjs` holds an exclusive Web Lock per profile and refreshes the mirror after acquiring it, preventing stale concurrent writers. A second new client gets a translated close-other-window/retry screen. Old cached versions do not participate in this lock: close old windows before opening the upgraded app; SW updates still wait for clients to close. `sessions_test.dart` exercises canonical repository behavior in real browser IndexedDB; `test_browser_storage.mjs` separately tests the actual JS store, aborts, lock handoff and QA cleanup. Recent reads/sorts the existing in-memory file mirror, then returns canonical cursor pages; very large libraries remain a performance follow-up. Browser eviction can still clear storage. |
| W05 | SharedPreferences has its own `mobileMaiaNative.` prefix. QA uses an isolated prefix/database/cache so tests do not alter user games. | `main.dart`, `bridge.dart`, `native/platform.mjs`, `host.mjs`. Preserve established normal keys and migration compatibility; clear only the exact QA namespace. |
| W06 | Dart isolate jobs are scheduled asynchronously on the browser thread. Native session/sampling work and the existing review classifier are reused. | `browser-app/platform/isolate.dart` replaces the Dart isolate import and implements the existing run/spawn/port protocol. PGN workers send their result instead of calling native `Isolate.exit`. `isolate_test.dart` covers yielding, flush completion, result/exit order, cancellation before start and closed ports. Synchronous work cannot be interrupted mid-call; this is not a background worker. Review responsiveness/cancellation when new background work is introduced; long-game phone performance remains a test requirement. |
| W07 | File picker, PGN save/share, FEN clipboard, external links, audio and screen wake lock use browser APIs. The pinned file_picker/share_plus web implementations handle PGN bytes/save/share; export uses `XFile.fromData` because virtual file paths are not browser URLs. Pending Android PGN intents are unavailable. | `BrowserMaiaChannel`, `native/platform.mjs`, `sound_effect.dart`. Reconcile newly added MethodChannel methods. Clipboard/audio/wake behavior depends on browser permissions, user activation and lifecycle. |
| W08 | Light/Dark/System default and pure black use the original appearance controller. Browser System default follows OS light/dark. Android wallpaper-derived dynamic colors are unavailable, regardless of Android version; the disabled control explains that accurately. | `app_appearance.dart` platform guards and capability subtitle. Do not replace System default with wallpaper colors, fabricate a palette, or infer Android version from a browser. Preserve app theme/settings behavior. |
| W09 | Android Material presentation is used on all browser platforms to match the app. Roboto and native icon fonts are local; icons are not tree-shaken, preserving the same icon assets across compiler targets. | `app_appearance.dart`, generated pubspec/fonts, build flags. Verify toolbar/settings icons, accessibility, light/dark and translations after SDK/asset changes. Flutter may fetch missing-script/symbol fonts; used fallbacks are cached when possible. A language first opened offline may lack its extra fonts. |
| W10 | Eboard controls are excluded from web scope. Transport code is still canonical source but Home/Settings entry points are hidden. | Two guarded `play.dart` substitutions. Check for new eboard entry points on upgrade. Do not port Bluetooth/USB/serial/device setup implicitly. |
| W11 | Diagnostics/PGN identify browser and 5M. In the WebKit JavaScript fallback, Copy diagnostics reads a local main-thread snapshot even if the worker is blocked: stage/elapsed time, bounded trace, last message/heartbeat, runtime memory/profile, failure and last five inference timings. PWA status collection is capped at 1.5 s so it cannot block export indefinitely. | `diagnostics.dart`, `play.dart`, `samplingMetadata`/`systemDiagnostics` in `native/platform-compat.mjs`, `native/maia-client.mjs`. Standard-path engine diagnostics retain their implementation. The entry adapter adds a bounded local scanner snapshot (picker/photo preparation/loading/finding/preparing/reading timings, page navigation metadata and at most 24 events). A session-only metadata marker, never a photo or filename, reports a pending pick interrupted by a page reload and expires after ten minutes. Keep diagnostics local/bounded and collect without starting/downloading an engine. A browser process killed by iOS cannot finish a diagnostic export or run a timeout; watchdogs handle surviving pages, not OS termination. Audit new labels/exports on upgrades. |
| W12 | The same Flutter entry/UI builds to DartWasm/SkWasm and dart2js/CanvasKit. Flutter's default browser gates select the fallback (the pinned SDK disables Wasm for Safari/Firefox); `?renderer=js` forces it for QA. In a disposable hash-pinned dartchess copy, a conditional SquareSet export uses exact unsigned 32-bit limbs for JS and retains upstream int64 for Wasm. Constant board/castling masks are split without changing rules. dartchess 0.15.0 adds 933 Zobrist/Polyglot masks; the JS branch uses exact BigInt values and repetition keys, while Wasm retains upstream int64. The debug formatter supports both types. No COOP/COEP or unsafe browser flags required. | `browser-app/chess/square_set_js.dart`, `tools/prepare_browser_chess.py`, `browser_entry.dart`, build helper. Locked Pub resolution precedes a scratch-only package-config redirect; never patch shared Pub cache. Preserve equality/hash, modulo-64 subtraction/shift semantics, constructors/iteration/mirrors, and source-tree hash guard. Every build runs BigInt arithmetic checks, known perft, and upstream VM vs compiled-JS game/FEN/SAN and all en-passant-mode Zobrist hash comparisons (`tools/test_browser_chess.py`). Check actual Safari engines/storage/offline on devices; desktop compilation is not iOS qualification. Diagnostics report the actual Dart compiler. |
| W13 | `/play/` presents a phone frame on desktop and a full viewport on phones. Installation metadata launches this same app route in standalone mode. | `host.css`, `host.mjs`, `manifest.webmanifest`, locally resized original app icons. Homepage/research stay ordinary static HTML. Verify desktop, phone, installed safe areas and browser Back/navigation. |
| W14 | Installation or Save for offline use enables a custom `/play/` service worker that precaches a content-versioned, hash-checked shell for both compiler targets. CanvasKit's full variant is selected consistently so fallback clients have the right cached renderer. Settings can save/check selected Maia, CPU runtime, Stockfish and the board scanner for offline play/recognition. Updates wait until existing clients close; no forced reload during games. | `browser-app/pwa/sw.js`, generated asset list in the build helper, `pwa.mjs`, browser-only `settings.dart`. The 40 MiB shell budget includes JS/full CanvasKit and both SkWasm variants; source maps and unused CanvasKit variants stay excluded. Never cache whole-site navigations or unverified model bytes in the shell. Engine caches remain independent across updates; the generated custom CPU loader/config/licenses join the shell, while its verified Wasm bytes join the engine cache with the model (excluded from shell). Scanner models/Wasm use a separate verified scanner cache; its loader/config/license join the versioned shell. Offline play/analysis readiness stays independent of scanner readiness. Missing/failed scanner files have a separate translated status and retryable warning; scanner failures must not reject a successful play/analysis save or mark scanning ready. Test both targets' offline cold launch and real engines, failed/quota-limited installs, waiting updates and saved-game preservation. |
| W15 | Human move timing defaults to on for new browser/PWA profiles and Reset settings to default. Existing saved choices, including off, are preserved. The app's existing timing sampler and elapsed-inference-time handling are reused; move selection and analysis are unchanged. | 2.8 now defaults human move timing to on upstream (`human_timing.dart`). The three obsolete web patches have been removed. The canonical preference reader/writer and timing implementation stay unchanged. Public `source.json` records `browserDefaults`. On source upgrades, check fresh settings, saved off/on after reload, and reset behavior. No Android source or release changes apply. |
| W16 | Browser-only install/offline controls, installation help, download sizes, progress, update instructions, errors and the browser system-color explanation follow the selected app language in all ten supported languages. Raw runtime exceptions remain available under translated Technical details for diagnosis. | `browser-app/l10n.json`, `tools/prepare_browser_localizations.py`, generated `lib/browser/strings.dart` and `browser-app/platform/settings.dart`. Uses Flutter's resolved `Localizations` locale, so the app's saved choice and System default stay authoritative and switching languages rebuilds immediately. Preparation rejects missing languages/keys and records the catalog hash in public `source.json`; canonical app catalogs are unchanged. Known engine/PWA phase text is translated at the display boundary without altering either inference adapter. Every build runs `browser-app/test/localizations_test.dart` for live locale changes and progress/error translation coverage. Reconcile locale additions and phase values on upgrades. No native companion port applies. |

| W17 | Board scanning reuses the pinned 2.8 Home/editor entry points, source sheet, photo/progress/error dialog, editable placement/orientation and Analysis handoff. Camera and library use browser file inputs; decoding and inference stay on the device. Only placement/viewing side change; the native editor preserves turn/clocks and filters castling rights. No camera-pick recovery after a browser process dies. Foreground return can recover a selected file but never infers cancellation from an empty input. Native cancel or explicit editor Back/disposal releases a pending chooser; late delivery beyond one second remains valid. Page exit aborts pending work. A completed selection removes listeners before decoding, so late callbacks cannot cancel processing or a later pick. | `board_scan.part`, `bridge.dart`, `scanner-{host,image,core,worker,assets}.mjs`; reversing the single browser-only pending-picker disposal hook restores the pinned editor file hash; every editor widget and domain operation stays canonical. Browser safety limits: JPEG/PNG/WebP, 16 MiB encoded, 24 million decoded pixels, longest side 1288; oversized/unsupported files use native translated errors. The bounded preview is an ephemeral Blob URL, never an IndexedDB file or upload. Release Maia when opening the chooser, without awaiting before its user-gesture-bound click; scanner runs in a separate lazy non-shared 256 MiB worker, terminated on success/error/Back/deadline. Pinned ordinary-Git scanner models are size/SHA-256 checked before cache/use; neither models nor 79M weights enter website Git/deploy. Save for offline use includes both scanner models/runtime; a small picker adapter is loaded before taps to preserve Safari gesture handling, without loading models/starting inference. Native Kotlin pixel/decode goldens, real-model upstream/custom parity, native Flutter dialog/FEN handoff, lifecycle/error/cache tests and offline browser worker checks guard this port. Physical iOS/Android camera/lifecycle acceptance remains required. See [scanner implementation and verification](pwa-board-scanner-2026-12-12.md) and the [camera handoff correction](pwa-camera-handoff-2026-12-16.md). |

Paths abbreviated as `native/` above are under `site/play/`. Canonical app
translations remain unchanged; web-only copy has its own complete catalogs.
The [2026-11-01 translation verification](pwa-translations-2026-11-01/verification.json)
records the live Japanese update check, catalog coverage, CI and cleanup.
Restoring the full-model download UI
requires a verified non-LFS host and new bandwidth assessment. Physical-phone
memory/performance testing, first-use offline language fonts and long-game review
responsiveness remain explicit follow-ups, not parity claims.

## App-source upgrade checklist

1. Read the target Stable/Preview release instructions; select an exact app
   commit intentionally. Review its diff from the previous pin, including
   dependencies, all new imports, MethodChannels, file/isolate calls, lifecycle,
   model formats, UI/settings and artwork/licenses. Do not publish/promote an
   Android release as a side effect of a web update.
2. Update the source pin in the preparation helper, workflow and this register.
   Update the compiler pin only when required and assess browser compatibility.
   Reconcile **each** W01–W17 adaptation with the new source. Delete obsolete
   patches rather than preserving outdated app behavior. A failed exact-fragment
   guard is a review prompt, not a reason to loosen the assertion globally.
3. Prepare a new disposable project. Inspect every file listed as a modified
   platform boundary. Keep the canonical UI/domain hash assertions: update the
   expected source/pin rather than independently editing protected widgets.
   If a newly needed UI adjustment is truly web-specific, describe it here,
   bound its transformation precisely, and test the shared behavior it touches.
4. Run site/research checks, inference/runtime tests, PWA tests, and the pinned
   Flutter build with the shared SDK/pub cache and disk preflight. Inspect
   generated `source.json` and the offline asset list for source/model leakage,
   accurate provenance, cache version changes and size budgets.
5. Verify real drag/tap/legal/highlight behavior; Maia reply and analysis rows;
   PGN/FEN/editor; settings/theme; reload/Recent games; game review; old saved
   data; install flow; offline cold start with real engines; failed downloads;
   safe updates with an open game. Include physical Android/iOS lifecycle and
   representative long-game tests when those surfaces change. Desktop viewport
   emulation does not establish phone performance.
6. Prepare a PR for owner review. After an authorized merge/publication, check the actual public artifact/source manifest and affected
   behavior, retain compact evidence, and clean only task-owned bulk/processes.
   Report remaining web differences. Shared native build/tooling changes require
   Stable/Preview companion assessment; website-only adapters need no native port.

## Guard limits

Web entry scripts and their PWA dependency use content-hash query versions even
before the service worker is enabled. Compiled assets use content-hash directories.
Preserve both when changing the build; an uncontrolled first visit must not mix
new app code with an old HTTP-cached platform/install controller.

Exact replacement counts detect changed patch sites. UI hashes establish that
selected files came through preparation unchanged; they do not prove all app
features work on the web. Compilation catches many API changes, while runtime
and offline tests catch platform behavior. A new MethodChannel or platform-only
feature can compile but fail only when opened, so the source-diff/API review above
is mandatory. Use these checks together, not as an automatic feature-parity claim.
