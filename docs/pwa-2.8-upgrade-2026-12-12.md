# PWA 2.8 upgrade verification — 12 December 2026

This is a website-only upgrade from Stable 2.5.0
(`aeea49817c34f48397e910894414c1d8b0352124`) to the published Stable 2.8.0
(`696ade1f61c58e228ad8d079f9174b59d740bf81`, `v2.8.0`, `2.8.0+87`).
The native checkout was read only. Preparation uses `git archive` of the pinned
commit and changes only disposable browser copies. There is no Android change,
Stable/Preview app promotion, native tooling companion, merge or publication in
this task. The owner reviews the website PR before merging.

## Scope and source review

The PWA now builds 2.8's Home, Settings, Recent games/history/filter UI, analysis,
manual editor, game review and endgame drills. The protected analysis/board/review
widgets and all ten native translation catalogs retain their source hashes.
The Recent games UI suffix is also compared byte for byte during preparation.
See [the continuing adaptation register](WEB_ADAPTATIONS.md) for every web boundary.

The source review covered the new SQLite repository, PGN collection and
file-picker/share APIs, isolate ports/classification, sound_effect API, tree and
repetition/hash changes in dartchess 0.15.0, native channels and scanner assets.
Browser adapters reuse the canonical parsers, schemas, history/tree conversion,
fingerprints, game lifecycle, chess rules and engine presentation.

- 5M CPU inference and both existing browser runtimes are retained. The standard
  worker/256 MiB loader remain byte-identical; a normalized body hash protects
  standard dispatch/inference while permitting the explicit storage-only batch
  addition. The 79M browser download remains disabled. No model weights enter the
  deployment or Git.
- The owner confirmed that Android's SQLite choice is not a web requirement.
  Existing IndexedDB store, virtual paths, envelopes and preference keys stay in
  place. There is no SQL emulation, additional SQLite runtime or bulk migration.
  New persistence methods preserve old backups and unknown formats, rotate a
  readable backup with each save and commit imports/deletions atomically.
- A per-profile Web Lock prevents new PWA windows from overwriting each other's
  stale file mirrors; the mirror refreshes after lock acquisition. This does not
  retrofit locks into an old cached client. Close old PWA windows for the update;
  service-worker activation continues to wait for clients, without forced reloads.
- Native human timing already defaults on in 2.8, so the obsolete web default
  patches were removed. Saved choices remain authoritative.
- Camera shortcuts/recovery and scanner model weights are excluded. Manual board
  editing remains. Electronic-board controls remain excluded.
- PGN exports use actual bytes with the pinned web file-picker/share plugins.
  Browser audio matches sound_effect's new API. Isolate scheduling reuses the
  canonical parsers/classifier on the browser thread; it is not a worker thread.
- dartchess JS retains exact paired-bitboard arithmetic and now uses exact BigInt
  Zobrist hashes/repetition keys. Wasm keeps upstream int64 behavior.

## Automated checks

The complete website build passed locally using the shared pinned Flutter
3.47.8 SDK and locked upstream dependencies. CI runs the same checks:

- Static site, research source verification, browser catalogs, inference tensors,
  Stockfish asset integrity, standard/compatibility routing, deadlines/cancellation
  and service-worker install/update/offline-cache tests.
- Five Flutter localization/scheduling tests.
- Eight browser repository tests using real IndexedDB: legacy files remain
  unchanged when listed; comments and variations survive open/reload/export;
  previous-only checkpoints recover; deletion cannot resurrect backups; newer
  formats cannot be overwritten; Recent pagination/filter/selection ordering;
  import deduplication, edited annotations and durable reload; 5M PGN identity
  round trips; aborted imports leave all previous games; UTF-8/bytes/temp exports.
- A separate headless-Chrome test of the actual JavaScript file store, including
  atomic aborts, mirror/durable-state agreement, exclusive-window rejection,
  refreshed state after lock handoff and closed connections allowing QA deletion.
- Unmodified dartchess VM == adapted VM == compiled JavaScript: 19,008 bitboard
  checks, 6,042 played-move checks, 165 perft positions/717,822 nodes, plus exact
  position hashes across en-passant modes and played games.
- Real 5M standard-runtime comparison: 16 complete policy/value runs are bit
  identical with the bounded loader; oversized memory-reservation rejection is
  exercised separately. Real WebKit CPU-runtime comparison: 16 runs, maximum
  policy difference 0.0000191, value difference 0.00000132, score difference
  0.000000411; within existing reference tolerances. This is not an iOS benchmark.
- Release WebAssembly and JavaScript builds; deployment asset-leak and size checks.

Compact machine-readable results live in
[pwa-2.8-upgrade-2026-12-12](pwa-2.8-upgrade-2026-12-12/verification.json).

## Browser observations

Chrome 158 on macOS, desktop phone frame and 390 × 844 viewport, isolated
`qa=upgrade28&offlineqa=1`; no real games/preferences touched:

1. Home/Settings use 2.8's screens. Human timing starts on. Japanese selection
   translates native settings and the browser installation/offline/theme copy.
2. Dragging e2–e4 works; real 5M Maia replies Nc6. Leaving Home archives the game.
   Recent displays its opening and unfinished state; reopening restores it.
3. Analysis displays two real Stockfish lines and M1500 probabilities
   (e4 64%, d4 24%, c4 3%, other 9%). Manual editor opens without a camera action.
4. Save for offline use completes with “Ready for offline play and analysis.”
5. Stop the local HTTP server and confirm its port is unreachable. Reload the
   default build, then launch analysis successfully with Maia/Stockfish results.
6. With the server still stopped, load `renderer=js`. Home, saved Recent game and
   both analysis engines work. Visible QA diagnostics report `dart2js/CanvasKit`,
   `shellReady: true`, `offlineReady: true`, and verified model/runtime downloads
   sourced from the prototype cache, not the network.
7. End-test reports “Test data cleared. App workers closed.” The temporary tab is
   closed and viewport override reset. The local server stays stopped.

## Review limits

No physical iOS 16/Android or installed-home-screen lifecycle run was performed.
Chrome's forced-JS test does not establish physical Safari memory/performance.
Large PGN parsing/classification still executes synchronously after yielding;
Recent still reads/sorts the established in-memory file mirror before paging its
UI. Very large game libraries and long reviews need phone performance testing.
Browser storage remains subject to eviction; PGN exports remain important.

The PR stays draft for owner review and device acceptance. Production is unchanged
until an authorized merge. No analytics or tracking was added.
