# PWA camera handoff — 16 December 2026

A captured photo could be treated as Cancel before the browser delivered its
file. Home's canonical scan flow opens the editor with `closeOnCancel: true`,
so a null picker result silently popped it back to Home. The user reproduced
this on the installed Android Chrome/Wasm PWA; choosing an existing photo worked,
although a scan took 33 seconds. The report identifies public bundle
`95c77aadb086eae5`, website revision `7ac303f6a396e509212afe789c856ed4c73a11fd`.

The old adapter resolved an empty input as cancellation one second after focus
or visibility returned, and could do the same on a page interaction. A synthetic
late-camera-delivery test reproduces that erroneous null result. Earlier tests
only delivered the photo within the grace period and missed the later case.
Several `app-started` entries also leave a possible page-restart issue unresolved;
the available report does not prove that Android discarded the page.

## Correction

Camera/gallery return now waits for native `change` or `cancel`, page exit, or
explicit editor Back/disposal. Foreground inspection can recover a positive file
selection; an empty input never proves cancellation, regardless of elapsed time
or a page interaction. Input handlers, foreground listeners and timers are removed
on completion. A late camera file remains accepted after the former deadline.

The browser export adds one guarded editor-dispose call, conditional on its own
`_scanning` state, to cancel a pending browser picker when Back closes the editor.
This preserves recovery on browsers that omit native cancel without guessing
that a still-pending camera was canceled. Reversing that single platform hook
must restore the complete pinned native editor hash. Every editor widget, FEN
operation, dialog, translation and analysis handoff remains canonical. The
native app repository remains read-only. This is a website-only fix PR, with no
Stable/Preview native tooling companion and no automatic merge/deployment.

Maia release starts before the external camera opens to reduce overlapping
memory use. The adapter does not await it before `input.click()`, preserving the
browser gesture. Native app inference, browser model/runtime files, saved games,
offline play readiness and the 79M/LFS restriction are unchanged.

## Local diagnostic evidence

`browserRuntime.scanner` adds a local snapshot with at most 24 bounded events:
picker selection/cancel, photo preparation, scanner startup/loading, finding,
rectification/preparation, piece inference and completion. Elapsed timestamps
allow the 33-second report to be separated into phases; this change makes no
claim of native-level speed or a measured phone speedup. No model starts or
downloads merely to export diagnostics.

A session-only pending-pick marker records just source (`camera`/`library`), start
time and page-start identifier. A new page can report an interrupted pick for ten
minutes; the marker is consumed then. It contains no photo, filename, FEN or move
data. Diagnostics include actual navigation metadata and `document.wasDiscarded`
when the browser exposes it. Page replacement is evidence of interruption, not
proof of the OS reason. The normal game-file/IndexedDB store never holds photos.

The fix does not recover a camera file lost when the browser process itself is
terminated. A fresh phone diagnostic will distinguish positive selection,
explicit cancellation, decoding/inference failure and an interrupted page.

## Verification

Regression checks cover camera focus/visibility return with an empty input,
photo delivery after the former one-second deadline, unrelated interactions,
native cancel, explicit Back and retry, late callbacks, cleanup, metadata-only
restart detection and both engine diagnostic routes. A real Chrome test delays
the camera file by 1.6 seconds, then checks native selection and explicit pending
picker cancellation before normal recognition and both offline renderers.
Flutter tests exercise editor Back with a genuinely pending picker future and
then reopen the same shared scanner successfully, alongside the existing FEN/
orientation/error and independent offline-settings cases.

Physical Android camera and restart verification remains pending. Neither the
33-second phone time nor a system camera round trip is simulated by desktop
inference timings. Compact results and task cleanup are retained with the PR.
