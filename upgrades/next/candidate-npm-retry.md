# Upgrade Guide — vNEXT

<!-- bump: patch -->
<!-- internal-only -->

## What Changed

The signed candidate build retries its dependency downloads up to three times, like the stable publish job, so one registry timeout no longer fails the build.

## Evidence

Run 48758654996 (11 Dec) failed once on ETIMEDOUT fetching onnxruntime-node and passed on a hand re-run. The new loop was tested locally with a stub npm: it passes after two failures and exits with npm's status after three.
