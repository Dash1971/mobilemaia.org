# Asset provenance

The original icon and older screenshot files below were copied unchanged on 2026-10-24 from
[`Dash1971/maia-chess-android` at cd2551f70f9dde903d4bf543c7ea309beecee58f](https://github.com/Dash1971/maia-chess-android/tree/cd2551f70f9dde903d4bf543c7ea309beecee58f).
No generated app screens or invented gameplay are used.

| Website file | Source path | Context |
| --- | --- | --- |
| `site/assets/icon.png` | `fastlane/metadata/android/en-US/images/icon.png` | Stable blue app branding |
| `site/assets/play.jpg` | `docs/screenshots/20260906_v0_live_game_opening.jpg` | September 2026 play example |
| `site/assets/analysis.png` | `docs/screenshots/20261003_v1_stable_2_2_analysis_board.png` | Stable 2.2, dual Maia and Stockfish |
| `site/assets/review.png` | `docs/screenshots/20261003_v0_stable_2_2_brilliant_review.png` | Stable 2.2, Byrne–Fischer review example |
| `site/assets/graph.jpg` | `docs/screenshots/20260906_v0_review_graph.jpg` | September 2026 evaluation-graph example |

Screenshots are illustrative and may differ from the current release. Display
frames, scaling, and positioning are CSS; screenshot image files are unedited.
They do not constitute release qualification evidence.

The app source is AGPL-3.0-only. Screenshot content includes upstream artwork,
including Lichess Chessground and Cburnett pieces by Colin M. L. Burnett, which
retain their respective rights and licences. Corresponding source and notices:

- [Pinned app source](https://github.com/Dash1971/maia-chess-android/tree/cd2551f70f9dde903d4bf543c7ea309beecee58f)
- [Pinned component notices](https://github.com/Dash1971/maia-chess-android/blob/cd2551f70f9dde903d4bf543c7ea309beecee58f/THIRD_PARTY_NOTICES.md)
- [Local copy of app notices](APP_NOTICES.md)

## Homepage gallery

The five unedited PNGs in `site/assets/gallery/` come from
[Stable 2.8 (`696ade1`)](https://github.com/Dash1971/maia-chess-android/tree/696ade1f61c58e228ad8d079f9174b59d740bf81/fastlane/metadata/android/en-US/images/phoneScreenshots).
The [gallery record](https://github.com/Dash1971/maia-chess-android/blob/696ade1f61c58e228ad8d079f9174b59d740bf81/docs/screenshots/20261212_stable_2_8_gallery.md)
documents capture inputs, artwork, dimensions and SHA-256 hashes. The app
licence and artwork notices above apply. The original files remain available
at their existing URLs for external links.

| Website file | Stable store file | Content |
| --- | --- | --- |
| `analysis.png` | `1.png` | Byrne–Fischer with illustrative live suggestions |
| `review.png` | `2.png` | Recorded computer analysis |
| `scanner.png` | `3.png` | Board Editor with a recorded scanner result |
| `drills.png` | `7.png` | Endgame drill setup |
| `games.png` | `4.png` | Sample Recent games library |

The F-Droid project's [Get it on F-Droid badge](https://f-droid.org/docs/Badges/)
is licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
`site/assets/get-it-on.svg` is the unchanged [English SVG](https://f-droid.org/badge/get-it-on.svg)
(SHA-256 `6cc2f4259302860af29a771a01515b29033415c9a3508e1dac5377e8e0c2131c`).
The homepage and research use system fonts and same-site assets.

## Research guide

The guide text, research-index source and five SVG figures are imported unchanged
from [`Dash1971/mobile-maia-research` at 2ac32240764adda087056a5e159d7c31a20df1ca](https://github.com/Dash1971/mobile-maia-research/tree/2ac32240764adda087056a5e159d7c31a20df1ca).
Original documentation and figures are AGPL-3.0-only, copyright Mobile Maia
contributors. This is independent project research, not an official Maia-team
publication. `research-source/manifest.json` records each original path, local
destination and SHA-256; it is updated together with the imported source.

The guide's figures are `opening-switch`, `top-p-example`, `opening-mix`,
`costly-moves` and `match-scores`, copied byte-for-byte from
`guides/choosing-maia-settings/figures/*.svg`. HTML uses the source PNG captions
as alternative text for the corresponding SVG. Figures are scaled with CSS;
their values and content are not redrawn or altered. Full-size originals can be
opened from each figure. Reports, dataset provenance and reproduction tools
remain in the research repository, linked at the imported commit.

### Score reliability — 27 October 2026

The complete visual report and its four SVG figures are imported unchanged from
[`mobile-maia-research` at 74d8684db865753080da72c6f43b1973bbfd668e](https://github.com/Dash1971/mobile-maia-research/tree/74d8684db865753080da72c6f43b1973bbfd668e/studies/score-reliability-2026-10-27).
Original report text and figures follow the research repository's AGPL-3.0-only
licence; third-party material retains its upstream terms. The report's alternative
text is preserved when using the original SVG counterparts of its PNG figures.

The published figures are `visual-results-1600`, `visual-results-2600`,
`example-board` and `visual-worked-example`, under
`site/research/figures/score-reliability/`. The board is the exact recorded position
rendered by the source study's pinned chess library; see its
[board generator](https://github.com/Dash1971/mobile-maia-research/blob/74d8684db865753080da72c6f43b1973bbfd668e/studies/score-reliability-2026-10-27/build_example_board.py)
and [source provenance](https://github.com/Dash1971/mobile-maia-research/blob/74d8684db865753080da72c6f43b1973bbfd668e/studies/score-reliability-2026-10-27/README.md#source-provenance-and-attribution).
Figure bytes and the report are hashed in `research-source/manifest.json`.
Source data, model weights and inference tools are not served by the website.


## Inference lab runtime

The opt-in browser experiment vendors the ONNX Runtime Web 1.31.1 JavaScript
bundles and their matching CPU/Asyncify loaders unchanged from the official npm package. npm SHA-512
integrity and individual SHA-256 hashes are recorded in its `config.json`.
The corresponding [upstream release source](https://github.com/microsoft/onnxruntime/tree/6af1a932e2286d5c58166085d24c68783033edee)
and local MIT `vendor/LICENSE` / `vendor/ThirdPartyNotices.txt` identify rights
and dependencies. Its CPU (14,848,852-byte) and GPU Asyncify (28,747,738-byte) WASM binaries
are downloaded from pinned jsDelivr package URLs on Start and hash-checked
before use; they are not committed.
Both models retain the upstream AGPL terms and are downloaded from GitHub on Start.
5M uses the exact historical research export from original app source commit
`4e80de9402f6d1944d6582d7a6ab09b8b33fe223`, with SHA-256 and its attribution/licence
archive linked from the lab. 79M retains its existing current Android export pin.
No model weights or additional runtime dependencies were added to this repository.
The playable app additionally serves a derived copy of the pinned MIT CPU loader,
`site/play/native/ort-5m-256m.mjs`, for 5M. Its only functional edits reduce the
shared-memory maximum and corresponding heap-limit/growth constants to 256 MiB;
the initial 16 MiB and downloaded Wasm/model bytes remain unchanged.
`tools/prepare_browser_runtime.py` verifies the upstream SHA-256 and regenerates
the exact edits; CI/builds check it. The public source manifest records the
derived loader hash. Original lab/79M loaders stay unchanged.
Research reference cases are derived from the pinned score study, with source
hashes recorded in the lab config and independently calculated input hashes.


## Browser app source and assets

The playable edition compiles canonical app source
[`aeea49817c34f48397e910894414c1d8b0352124`](https://github.com/Dash1971/maia-chess-android/tree/aeea49817c34f48397e910894414c1d8b0352124),
including its vendored Dart Chessground, Cburnett pieces, LichessIcons, sounds,
translations and notices. It adds browser platform adapters from `browser-app/`
and `site/play/native/`. The earlier independent JavaScript board/rules UI and
its vendored chess.js/JavaScript Chessground assets have been removed.

Flutter is pinned to revision `737ba8f885dc774b53b442759999a312c9461e4e`
(3.47.8); its local rendering artifacts, Material/Cupertino icons and Roboto fonts
are included in the generated bundle. Flutter's compiled app license registry
includes package notices and bundled font licenses. The app's own license and
third-party notice files remain in the pinned source. `/play/app/source.json`
records the app commit, unchanged UI hashes, adapter boundaries and build IDs.
The website repository contains all adapter/build source under AGPL-3.0-only.

Unmodified `stockfish@19.0.1` Lite single-threaded worker glue is vendored locally;
its 1,845,971-byte WASM is downloaded at runtime from the pinned npm distribution
on unpkg and checked against SHA-256
`ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de`.
Corresponding engine/build source is `nmrugg/stockfish.js` tag `v19.0.1`, commit
`0d5dd7944f88c817c07a26bc4fb1905d5f9c46d6`. GPL-3.0 text is served in
`site/play/vendor/stockfish-COPYING.txt`. No WASM/model binary is checked in.
`site/play/assets.json` hashes the vendored Stockfish worker and license;
`site/play/stockfish.json` pins the runtime download. The source links are also
provided in the public privacy/credits page.

## PWA installation icons

`site/play/icons/icon-192.png` and `icon-512.png` are deterministic resized
versions of the original Stable app icon already recorded above.
`maskable-512.png` centers that same icon on the app background with a safe
margin for launcher masks. No new branding or generated artwork is introduced.
The manifest and service worker are original AGPL-3.0-only website code.

## Brilliant-move comparison — November 28, 2026

The article at `site/research/brilliant-moves/` is imported from the separate
Mobile Maia research repository. `research-source/brilliant-study/manifest.json`
records its immutable commit and the byte count/SHA-256 of every source file.
The older settings and score studies retain their original independent pin.

The board diagrams show the actual legal game positions; they are not app
screenshots. The twelve Cburnett WebP pieces are by Colin M. L. Burnett,
GPL-2.0-or-later, copied unchanged through the research snapshot from the pinned
application source. Diagram composition and reproduction code live with the
study. The imported GPL text and research source notices preserve attribution
and source access. Original article text, code and data-derived presentation
are AGPL-3.0-only; game records and third-party annotations retain their rights.

The article’s interactive boards display recorded results. They do not download
or run Stockfish, Maia, model weights, remote fonts or a third-party service.

The expanded report includes 42 online games from the pinned Open Brilly Finder
collection and two Chessbrah illustrations. The before/after diagrams use their
actual legal PGN positions. Recorded reference labels, the two detectors’ awards
and training overlap are documented separately; the diagrams are not screenshots
or evidence of an Android release.
