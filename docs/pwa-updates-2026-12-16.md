# PWA version and update controls — 16 December 2026

An installed PWA kept the previous shell while a new service worker downloaded.
Diagnostics showed `version=unknown build=unknown`, an old bundle and
`preparing:true`; Settings exposed neither a manual update check nor the
installing worker's progress. This made it hard to tell whether a fix was running.

The website-only Settings card now shows the loaded app version and short web
commit. Check for updates distinguishes checking, downloading, ready, current,
available and failed states. A newer publication has its own labeled version;
it never replaces the running-version label before the app actually reopens.
All new labels are translated in the ten existing browser catalogs.

The build helper embeds immutable version/commit/bundle metadata in the same
document that selects Flutter's content-addressed bundle. The entry adapter
captures it once and supplies Settings and diagnostics on both runtime routes.
The browser diagnostic header also uses it instead of PackageInfo's unavailable
unversioned metadata URL. Native source remains read-only.

The small generated `/play/latest.json` publication pointer is fetched only on
an explicit check, using `no-store` and a bounded request. It is deliberately
excluded from the offline shell; an offline check fails with retry guidance
rather than labeling a cached publication as current. Existing installations
also call their registration's `update()`. A normal uninstalled browser check
does not register a worker or download the shell, models or engines. Concurrent
checks share a request; download/integrity/quota errors remain visible.

Download progress is requested from the **installing** worker separately from
the active shell's offline status. A completed waiting worker displays the
existing instruction to finish the game, close all Mobile Maia windows/tabs
and reopen. No `skipWaiting`, client claiming, forced reload, storage migration
or game/engine-cache clearing is added. An existing PWA must first receive this
release through the previous update process before these controls can appear.

Validation covers explicit-check retry/timeouts, concurrent checks, no implicit
offline opt-in, active versus pending-worker progress, safe waiting behavior,
loaded versus latest version labels, diagnostics on both routes and Japanese
UI. The real-browser scanner/offline test also checks the current publication,
fails update checks with the network blocked in both renderers, then retries
online. Existing storage, inference, scanner and canonical UI/source guards stay
in the full build. Physical phone update UX remains a separate acceptance check.

During this work the owner supplied diagnostics confirming that PR #15 had
activated on their Android Chrome/Wasm PWA (`bundle-1e4736bf602e6a25`, worker
`e528e11d79d03e02056a`) and a camera scan completed successfully. Recognition took
35.5 seconds: about 1.3 s scanner loading, 8.9 s board finding, 10.3 s preparation,
and 14.9 s piece reading. This confirms a successful camera round trip for that
attempt, not a phone performance improvement or proof of every lifecycle case.
Performance optimization is outside this update-controls PR.

Website-only adapters need no Stable/Preview tooling companion. Android source,
model/source pins, saved games, 5M default, offline support and the 79M/LFS
restriction are preserved. Leave the PR unmerged for owner review.
