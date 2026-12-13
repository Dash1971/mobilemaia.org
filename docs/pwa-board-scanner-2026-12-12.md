# Browser board scanner — 12 December 2026

Website-only scanner implementation, based on published Mobile Maia 2.8.0,
`696ade1f61c58e228ad8d079f9174b59d740bf81`. Android checkouts are read-only:
source was exported with `git archive`/`git show`. No native edit, release,
Stable/Preview feature promotion or tooling companion applies. This PR stays
unmerged for owner review.

The prior 2.8 website upgrade intentionally deferred scanning. The owner has now
authorized this separate scanner PR. Electronic boards remain outside scope.

## Flow and browser boundaries

The original Flutter Home scan shortcut and editor camera action are enabled.
The source sheet, translated photo/progress/error dialog, correction tools and
Analysis action come from the pinned app. The complete editor file is protected
by a byte hash during preparation. Scanning replaces pieces and viewing side;
turn, halfmove/fullmove counters and valid castling rights follow the original
editor rules. A scan never silently creates a full game state or starts analysis.

The Android camera/file/bitmap bridge is replaced by browser JPEG/PNG/WebP file
inputs, including `capture=environment` for Take a photo. Browser camera chooser
presentation is controlled by the browser/OS. These are ordinary file picks,
not a continuous camera feed. No extra camera package or server is involved.
The small picker adapter loads before taps to avoid a module download between
Safari's gesture and `input.click()`. Models and the worker remain lazy.

Browser memory limits are intentional web adaptations: at most 16 MiB encoded,
24 million source pixels, maximum source dimension 32768, and longest decoded
side 1288 (the native picker's configured side limit). Dimensions are checked
before decoding. EXIF orientation is applied by the browser once; JPEG metadata
selects correctly oriented resize dimensions. A bounded PNG preview replaces the
original photo before Flutter displays it. A token maps only to ephemeral RGB/
Blob data; discard, cancellation and page exit revoke URLs. Photos never enter
the game-file adapter, IndexedDB, CacheStorage, a network request or a server.
Browser process termination cannot recover a camera pick; startup recovery stays
disabled. Unsupported HEIC files must be converted by the OS chooser or supplied
as JPEG/PNG/WebP. Native translated failure/size messages remain authoritative.

The pure JavaScript image/math port follows the pinned production
`BoardScanCore.kt`: two finder passes, area resize, 1/32 bilinear coordinates,
Gaussian filtering, projective rectification, four-rotation ensemble and
placement/orientation decoding. It does not recreate the app's screens.
`tools/scanner_oracle.kt` runs the unmodified Kotlin class to generate compact
pixel/decode goldens. Regenerate using a read-only source export and existing
shared Kotlin/JDK/ORT API jars (`tools/make_scanner_oracle.py`); do not patch the
native class or shared dependency caches.

## Models, runtime and offline support

`browser-app/runtime/scanner-models.json` pins the two models already shipped in
native 2.8, from ordinary Git at the exact source commit, not Git LFS:

| Model | Bytes | SHA-256 |
| --- | ---: | --- |
| boardfinder-v1-int8 | 1,428,260 | `92df98ca72bf8c9c67196a134188b3cc005681d35262724172ba61f705625f4f` |
| boardnet-v7-int8 | 2,030,975 | `b33235d84673b3f35e75edf8a307a073926d57e971b46785cc4fd0435f55139d` |

The scanner uses its own ORT 1.31.1 CPU/SIMD build with no shared memory or
threads and a 256 MiB binary memory ceiling. It includes the quantized CNN
operators needed by these models. The existing Maia CPU runtime, standard
worker, models and dispatch are unchanged. Before image decode/read, the Maia
worker is released; the normal app lifecycle prepares it again when needed.
The scanner worker terminates on success, error, Back/cancel or a 90-second
job deadline. Asset downloads have a 60-second deadline; configuration has 15
seconds. Failed/corrupt/quota-limited scanner downloads cannot count as scanner-ready; their warning does not undo a successful offline play/analysis save.

The recipe is `tools/build_scanner_runtime.py`, with the exact ORT source,
Emscripten, operator list and loader cleanup recorded in its package manifest.
`.github/workflows/scanner-runtime.yml` can reproduce the package on Linux;
artifacts are retained for three days and task-owned intermediates are removed.
`scanner-cpu.json` pins the verified website runtime release. Downloaded packages
and all model/fixture copies stay in ignored task scratch, never website Git or
the deploy directory. Native model licenses/notices remain in the app.

Save for offline use additionally saves both scanner models and runtime into
`mobile-maia-scanner-v1`. Each asset is size/SHA-256 verified before use/cache;
a corrupt entry is evicted. The scanner config, JS modules, runtime loader and
notices are included in the hash-checked shell. Runtime Wasm/model bytes remain
outside that shell and enter the scanner cache explicitly. Offline play/analysis readiness depends on the existing shell and engines. Scanner readiness and download failures appear separately, so missing scanner files do not invalidate existing offline games/analysis. The same save/check button retries scanner downloads. The browser-only saving
phase/help text is translated in all ten app languages. Old game files/settings
are untouched; safe service-worker activation still waits for open games/tabs.

## Verification and remaining acceptance

Compact results are retained under `pwa-board-scanner-2026-12-12/`.

Automated coverage includes native Kotlin pixel/decode parity; real generated
screenshot, book-photo and sideways-photo recognition; upstream versus isolated
runtime output checks; binary memory inspection; blank/malformed/oversized
images; EXIF byte orders/orientations; verified online/offline cache behavior;
quota/download failure and cancellation; stale worker isolation; and the actual
Flutter dialog, error Close/Back, orientation and preserved-FEN Analysis handoff.
The normal website, localization, Maia/runtime routing, chess, IndexedDB and PWA
checks remain in the build.

Desktop browser checks do not qualify physical iOS/Android camera behavior,
installed-PWA background/termination or memory/performance. Test those on phones
before treating the scanner as device-qualified. Reuse the same source/photo
correction flow; recognition can still make mistakes and needs user review.

The local release build passed for both compiler targets. Headless Chrome 158
with a disposable profile recognized all three images through the actual file
input, bounded browser decode and scanner worker. The scanner cache was deleted
before Save for offline use; after saving, network access was blocked. Cold
navigation separately reported `dart2wasm/SkWasm` and `dart2js/CanvasKit`, and
both recognized the book-photo fixture. Photos were discarded and absent from
the IndexedDB game-file mirror. The worker handler registers synchronously,
before asynchronous imports: the integration check caught and resolved an early
request being lost when a top-level await preceded handler registration.

The public wrapper was visually inspected at 1280 × 900 and 390 × 844; the
native Home scan action is visible beside Endgame drills. These are desktop
software-renderer checks, not phone performance measurements. The final shell
is 41,022,732 bytes against its 41,943,040-byte budget. Recognition adds about
8.5 MB of model/runtime data outside that shell. The existing 5M runtimes passed
16-run complete policy/value comparisons, 11 browser Flutter tests passed
(including legacy games and scanner handoff), and the existing chess/storage/
localization/site/PWA checks passed.

The [scanner runtime prerelease](https://github.com/Dash1971/mobilemaia.org/releases/tag/web-scanner-cpu-1.31.1-r1)
contains only verified runtime assets. Every published file was downloaded
anonymously and size/SHA-256 verified before cleaning the task's Linux build
export, SDK and intermediates. The scanner website remains undeployed pending
owner review and merge. CI repeats the build/integration gates on the PR.


## Review corrections — 13 December 2026

Claude’s first two review points are addressed in this same website PR. Play and
analysis retain their existing offline-ready contract. Scanner-only download
errors are bounded diagnostic details behind a separately translated scanner
warning; retries clear that warning. Settings shows play and scanner readiness
separately in all ten languages, including while scanner saving is in progress.
A base shell/engine failure still rejects the save and uses its existing error UI.

The chooser completes its original promise on cancel/change, page exit, or a
foreground-return fallback. Like the pinned `file_picker` web session, it gives
Safari’s focus-before-change ordering a grace period and checks for selected
files before treating focus as dismissal. This adapter uses one second and also
checks page visibility/focus; it does not run a timeout while the picker stays
open. A return-page pointer/key interaction can settle a missed cancel sooner.
All finish paths remove handlers, visibility/focus/interaction listeners and
timers, then remove the input before photo decoding. Late callbacks are ignored.
Tests cover missing events and retry, delayed change, already populated files,
background camera return, hidden/unfocused guards and pagehide cleanup.
Physical iPhone cancel/retry and rotation acceptance remains pending.

No model/runtime binary, app-source pin, saved-game format or Android source is
changed by these corrections. The website remains unmerged and undeployed for
owner review. The shell budget remains 40 MiB.

The [review-fix verification](pwa-board-scanner-review-2026-12-13/verification.json)
records the targeted Flutter/JS checks, real-browser missing-event recovery and
scanner-only failure/retry, both offline renderers, phone Settings inspection,
current shell budget and completed local cleanup.
