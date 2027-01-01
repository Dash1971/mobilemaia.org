# mobilemaia.org

The public website for [Mobile Maia](https://github.com/Dash1971/maia-chess-android),
an independent, free and open-source Android chess app built around Maia-3.

The homepage and research use plain HTML/CSS with no build framework, analytics,
cookies or remote fonts. The playable browser edition compiles the actual Flutter
app from pinned source with browser engine/storage adapters. Pages deploys the
static site plus the generated app bundle; APKs and model weights are never
committed or bundled. Local browser storage is described below.

## Preview and check

```sh
python3 tools/check_site.py
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

Open <http://127.0.0.1:8080>. Stop the server with Ctrl-C when finished.
Check narrow and wide layouts, screenshot selection/enlargement, FAQ disclosure,
keyboard focus, downloads, and the no-JavaScript fallback after relevant changes.

## Hosting

Canonical address: [mobilemaia.org](https://mobilemaia.org/).
The original [GitHub Pages address](https://dash1971.github.io/mobilemaia.org/)
redirects to the configured custom domain.
Pushes to `main` validate the site, build the pinned browser app, and deploy
`.scratch/browser-build/deploy` through GitHub Actions. Pull requests validate without deploying. In repository
Settings → Pages, use **GitHub Actions** as the source.

The domain is registered at 1984, which also hosts its DNS. GitHub has verified
ownership and attached the domain to this site's Pages configuration. See
[domain setup](docs/domain-setup.md) for the DNS records, certificate setup,
and checks used to complete the cutover. No paid 1984 hosting package is needed.

## Content and assets

### Research publication

`/research/` introduces the published studies and links to locally served
visual guides to playing settings and score reliability. The dedicated research
repository remains the source for
the text, figures, reports, datasets and reproduction tools. Research proposals
are distinguished from released app behavior and upstream Maia recommendations.

`research-source/manifest.json` pins the research commit and SHA-256 of every
imported file. The Markdown snapshots and nine original SVG figures are kept
locally; no assets or article text are fetched by a visitor's browser.
`tools/research.py` generates the research HTML pages using Python's standard library.

To update, review the research repository and choose a full, immutable commit:

```sh
python3 tools/research.py --update FULL_RESEARCH_COMMIT_SHA
python3 tools/research.py --check
python3 tools/check_site.py
```

Review the generated content and check desktop/mobile layouts before publishing.
Running `python3 tools/research.py` without flags regenerates offline; `--check`
verifies source hashes and exact generated HTML without network access or writes.
CI runs that check before validating and deploying `site/`. Edit the original
guide in the research repository, then import its new commit here; do not edit
the generated pages independently. The renderer deliberately rejects unsupported
Markdown blocks and requires review if the study index changes shape.

### Brilliant-move comparison

`/research/brilliant-moves/` introduces Mobile Maia, its existing En
Croissant-derived detector and Open Brilly Finder, then compares nine classical
games and 42 online games, including two Chessbrah examples. A separate
27-game Ginger sample checks the result outside the published development data. It is a separately
pinned article and interactive viewer.
`tools/brilliant_study.py --update FULL_RESEARCH_COMMIT_SHA` imports
its bounded file manifest, source body, local figures/pieces and recorded
results. It preserves the existing browser app and historical research pins.
`tools/research.py` renders the new page/index entry and checks all imported
bytes and exact generated output through the normal `--check` gate.

The article explains the planned 2.7 adoption, measured gains and remaining
misses. Editing the article’s canonical content belongs in the research
repository; reimport a reviewed commit rather than changing the copied files.
Classical examples identify the published source and show both named detectors
in all three analysis modes; board pairs show before and after the same move.
No engine or model runs in this viewer.
Run `python3 tools/test_brilliant_study.py` for offline importer checks covering
immutable references, target isolation, byte integrity and unchanged files on failure.

### Browser inference prototype

`/lab/inference/` compares two unchanged Maia-3 ONNX exports:

- **5M is the default:** 21,346,652 bytes, SHA-256
  `ddae2aa893b5ca7ec94d24178871f1c337d09fd72ff38abe8d76b8ecf08cb942`.
  This is the historical research export, fetched directly from the original
  immutable Git blob. First download including runtime is about 36 MB for CPU
  or 50 MB for WebGPU.
- **79M is optional:** the current Android export, 316,034,244 bytes, SHA-256
  `3454b03ae78baa64a87b345fdb1a457265d912caec531039b074f07eda0d8010`.
  It is fetched from pinned Git LFS media; first download is about 331/345 MB.

No model weights are checked into or served from this website repository.
The model selector updates the first-download estimate without downloading
weights. Downloads begin on Start. Cache keys use each immutable URL, so models
stay separate and a saved runtime can be reused across models. Reports and JSON
filenames identify the model; switching selections does not relabel an existing
result. 5M and 79M predictions differ; this is not a quality-equivalence claim.

The dedicated module worker downloads and verifies the chosen model and pinned
ONNX Runtime Web 1.31.1 backend-specific WebAssembly binary from jsDelivr.
Responses are checked against fixed sizes and SHA-256. Runtime JavaScript and
MIT/third-party notices are vendored locally, with hashes and upstream provenance
in `site/lab/inference/config.json`. Each model has a separate, hash-checked
reference file; 79M retains its original published goldens. The 5M goldens were
computed independently with native ONNX Runtime 1.24.3 and a NumPy encoder, also
checking value logits and selected policy logits. See
[5M validation and reproduction](docs/browser-inference-5m-2026-10-27.md).

A named Cache Storage cache can retain downloads on explicit user choice.
Clear saved downloads deletes only that cache. No result or input is uploaded;
JSON export is a local download. No PWA service worker is installed.

CPU uses one WASM thread for the GitHub Pages environment without COOP/COEP.
GPU is an explicit WebGPU-preferred path; unsupported nodes can execute on CPU,
and per-node placement is not asserted. Eight published native-reference cases
validate orientation, ratings and history on/off before timed runs. Tests use
batch 1 and request all model outputs. Cold session creation and first inference
are separate from warm median/p95; warm timings include encoding and output
readback. This does not measure full native/GPU memory, battery, installation,
background behavior or phone performance by emulating a narrow viewport.

Run `node tools/test_inference.mjs` (Node 22 or newer) for offline encoding,
score/statistics and runtime integrity checks. Full execution needs a real
supported browser and the large downloads. Stop/Clear and both backends must be
checked before changing this experiment. Model/runtime changes need fresh
reference validation; never swap a smaller/re-exported model silently.

### Playable browser edition

Maintainers: [Web adaptation register and source-upgrade checklist](docs/WEB_ADAPTATIONS.md)
records every intentional browser difference and what must be reviewed when
bringing new app features/UI across. Update it alongside adapter/source changes.

`/play/` runs the actual Stable 2.8.0 Flutter application from source
`696ade1f61c58e228ad8d079f9174b59d740bf81`. Desktop presents it inside a phone;
narrow screens fill the viewport. The app's board, drag/tap interactions, legal
moves, highlights, premoves, clocks, settings, analysis engine rows, PGN/FEN/editor,
Recent games and game review use canonical widgets and Dart logic. Browser
adapters replace native inference, Stockfish, storage, files, sound and wake lock.
Electronic-board controls are excluded. This replaces the separate JavaScript UI.

Maia uses the pinned 5M model on one CPU WASM thread. Its unchanged Dart encoder,
sampler and analysis logic consume full raw policy/value outputs from ONNX Runtime
Web. Stockfish 19 Lite runs in a local single-threaded UCI worker under the app's
own analysis scheduler. Smaller model/engine results can differ from Android.
Android/Chromium and Flutter Wasm keep the existing 5M worker and source-verified
256 MiB shared-memory loader. Only the WebKit JavaScript fallback uses a separate
model-scoped ORT build with no threads/shared memory and a 256 MiB binary ceiling.
The earlier shared-memory cap alone did not resolve the reported iOS 16 crash.
The 5M model bytes and app inference logic are unchanged. Compatibility
initialization has parent-thread deadlines/cancellation and bounded diagnostic
snapshots. See [isolation and verification](docs/maia-webkit-2026-10-29.md).
The 79M browser download and `?model=79m` override remain disabled to protect
Git LFS bandwidth. Board scanning uses the native 2.8 camera/library → photo progress → editable board → Analysis flow, with local browser inference and offline models. Photos are temporary and never uploaded or stored with games. See [scanner verification and browser limits](docs/pwa-board-scanner-2026-12-12.md).

Games and app data keep their existing IndexedDB store and file formats; settings keep their localStorage keys. The web edition does not need Android’s SQLite backend. Legacy game backups remain readable, and imports commit atomically. Close another open PWA window before editing the same games in the new version. Verified
model/runtime downloads can be saved in the inference lab's named cache. Nothing
is uploaded. The same Flutter app is built for DartWasm/SkWasm and JavaScript/
CanvasKit. Flutter selects the JavaScript build when its Wasm build is unsupported
or disabled for a browser (including Safari with the pinned SDK). An exact two-
limb bitboard adapter lets the existing chess rules run under JavaScript.
`?renderer=js` forces this path for testing. The CPU engines still use ordinary
WebAssembly, which does not require WasmGC. Physical iOS 16 compatibility and
performance require device testing; compilation is not that evidence.
Installation is available through Settings → Install and offline (or the browser's
Install/Add to Home Screen command). Settings → Save for offline use saves the
app plus selected Maia, CPU runtime, Stockfish and the scanner models/runtime.
The package includes both app builds; the WebKit compatibility runtime is smaller
than the standard Maia runtime. Wait for Ready for offline play and analysis before
disconnecting. Full offline saving is opt-in so an ordinary first visit does not
compete with Maia's download. Cached files can be evicted by the browser.

A custom, hash-checked `/play/` service worker controls only app clients. Existing
games remain on their running version; updates activate after all Mobile Maia
windows/tabs close. Engine files are cached independently, so an app update does
not deliberately discard model downloads. Installation does not give the browser
native inference speed. Start game now begins Maia preparation before the first
prediction. The native System default theme follows browser/OS light/dark;
wallpaper-derived Android system colors are unavailable through browser APIs.
Human move timing defaults to on for new browser/PWA profiles and when resetting
settings. Saved choices, including off, are preserved. This reuses the existing
app timing behavior; the Android app defaults and source remain unchanged.

Build using the official Flutter SDK revision pinned in the build helper:

```sh
python3 tools/build_browser_app.py --source /path/to/maia-chess-android \
  --flutter /path/to/flutter --scratch .scratch/browser-build
python3 -m http.server 8080 --bind 127.0.0.1 --directory .scratch/browser-build/deploy
```

The source checkout must contain the pinned app commit. Chrome must be installed
for the IndexedDB upgrade tests (`CHROME_EXECUTABLE` can select its executable). The helper enforces the
app's disk preflight, exports only source/assets without the 79M model, applies
guarded platform changes, and hashes canonical UI/logic files to reject changes.
Android app repositories are strictly read-only; all transformations target the
disposable browser build. The compatibility CPU package is fetched from its
hash-pinned website runtime release, not rebuilt for each app deployment.
Every compiled asset uses a content-addressed bundle path to prevent mixed old
fonts/code after deployment. Flutter service-worker generation is disabled; the build generates our scoped
service worker and its exact asset hashes instead.

After locked Pub resolution, the helper verifies dartchess 0.15.0's source tree,
copies it into task scratch and redirects only that project's package config.
The shared Pub cache stays untouched. Move generation is unchanged; split constant
masks and a conditional SquareSet export select native int64 or paired uint32.
The JS target preserves all 64 bits of the new Zobrist hashes with BigInt.
Every build compares the compiled-JS rules with unmodified upstream VM rules and
known perft counts and position hashes via `tools/test_browser_chess.py` before compiling the app.

Run `node --experimental-vm-modules tools/test_browser_runtime.mjs` for the raw
inference boundary, queue/error/disposal checks and pinned Stockfish integrity;
`node --experimental-vm-modules tools/test_compat_runtime.mjs` checks the isolated
worker, `node tools/test_maia_client.mjs` checks deadlines/cancellation, and
`node --experimental-vm-modules tools/test_runtime_routing.mjs` protects the
standard Android/Flutter Wasm dispatch and existing engine source hashes.
`node tools/test_inference.mjs` checks the shared encoder/reference/runtime pins.
`node --experimental-vm-modules tools/test_pwa.mjs` checks install opt-in,
offline routing, integrity failures/retry, update safety and cache isolation.
`python3 tools/prepare_browser_runtime.py --check` verifies the derived 5M loader.
For real inference memory/parity checks, use `tools/test_maia_memory.mjs` with
an explicitly owned ignored scratch directory (`owner.json`): modes `baseline`,
`bounded`, `reject-upstream`, then `compare`. It downloads only the pinned 5M/CPU
artifacts, tests all eight native-reference fixtures twice and compares complete
policy/value tensors. Remove task-owned models/runtime files after verification.
The build additionally runs `tools/test_maia_cpu.mjs` in isolated `original`,
`custom` and `compare` processes, checking real binary memory types and every
policy/value output against upstream and native fixtures. Its runtime package
is pinned in `browser-app/runtime/maia5m-cpu.json`; rebuild that package on Linux
using the dedicated workflow when its source/operators/build settings change.
See [implementation and verification](docs/browser-native-2026-10-27.md) and
[remaining work](docs/browser-app-roadmap.md). No Android checkout, release gate,
or shared Stable/Preview build helper changes; no companion app port applies.

### App and screenshot sources

The homepage gallery uses the [Stable 2.8 store screenshots](https://github.com/Dash1971/maia-chess-android/blob/696ade1f61c58e228ad8d079f9174b59d740bf81/docs/screenshots/20261212_stable_2_8_gallery.md).
See [asset provenance](ASSETS.md) for the illustrative inputs, original sources
and F-Droid badge licence. Keep Stable and Preview separate. The homepage uses
`site/home.css` so changes leave the shared stylesheet and PWA shell intact.
When updating the research highlight, compare each speed and both endgame
percentages with [the resignation report](site/research/resignation/index.html).
The links, gallery originals, all-speeds results and FAQ work without JavaScript.

Download links point to official distribution pages, not hardcoded APK versions.
Keep the homepage concise; detailed features and current release notes live in
the application repositories. The [Mobile Maia forum on Mute Chess](https://mutechess.org/forum/mobile-maia)
is the community home for questions, game discussions and Preview testing.
Discussions are publicly readable; posting uses a Nostr identity on Mute Chess.
The homepage community section and header link directly to the Mobile Maia
category. GitHub issues remain the place for tracked bugs and feature requests.

## Licence

Original website code: [AGPL-3.0-only](LICENSE), copyright 2026 Mobile Maia
contributors. Reused app assets retain existing rights and applicable upstream
licences. See [ASSETS.md](ASSETS.md), [app component notices](APP_NOTICES.md), and
the website's [privacy and credits page](site/about.html).
