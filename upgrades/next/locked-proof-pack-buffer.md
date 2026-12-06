<!-- internal-only -->
# Locked-screen test build no longer dies at the packing step

## What Changed

`scripts/build-locked-proof.mjs` ran `npm pack` through `execFileSync` with its default 1 MB output buffer and a piped stderr. npm prints one `npm notice` line per packed file to stderr (about 18,000 lines for this package), which overruns that buffer, so the build failed with `spawnSync npm ENOBUFS` after the TypeScript build and the universal Swift helper had already finished, and no manifest was written. The pack call now uses a new helper, `npmPackOptions()` in `scripts/lib/locked-proof-build.mjs`: stderr goes straight to the caller's stderr and only stdout (the tarball name) is captured, with a 16 MB buffer as margin. Script-only; nothing at runtime changes.

## Evidence

Mini, 2026-12-04, a booked locked-proof build of main 75609dcd at the normal npm log level, started 11:00 PT: exit 1 at 11:02 after 135 s, log ends `[locked-proof] spawnSync npm ENOBUFS` after 18,388 lines of `npm notice`. The same unchanged build run with `npm_config_loglevel=warn` (notices suppressed) finished at 11:05 and wrote its manifest. The new unit test runs a child that writes about 2.6 MB of notices to stderr and the tarball name to stdout: with `npmPackOptions()` it returns the name; with stderr piped on the default buffer it throws ENOBUFS.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).
