<!-- bump: patch -->
## What Changed

A complete test run installs its packages without the download of the tunnel program (20 of about 36 MB a run). `npm ci` gets `scripts/install-without-tunnel.sh` as the shell for install scripts; it skips the script of `cloudflared` and hands every other one to `/bin/sh` unchanged. A tested tree without that file installs as before. An ordinary installation of Instar is not touched.

## What to Tell Your User

Nothing. It concerns only machines that test changes to Instar.

## Summary of New Capabilities

A test run no longer downloads the tunnel program.

## Evidence

- The change: 304 of 304 cases pass in 2 files, 0 skipped (our Linux machine, result tunnelkept2G).
- The change: 3,669 of 3,671 cases pass in 221 files, 2 skipped.
- The change: 560 of 560 cases pass in 12 files, 0 skipped.
- Damaged on purpose (the new case on the old program): 303 of 304 cases pass, exactly 1 fail (our Linux machine, result tunnelkept2R).
