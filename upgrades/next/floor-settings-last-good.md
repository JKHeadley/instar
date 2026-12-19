## What Changed

A correction in the merge floor's GitHub settings read (`src/localVerify/floorGate.ts`).

**Last good read for slow spells.** When a settings read is still missing only because of a transport failure (for example a TLS handshake timeout), the floor now takes that value from the last fully fresh, effective read, if that read is at most 5 minutes old (`FLOOR_LAST_GOOD_MAX_MS`). A fresh read is always attempted first. HTTP errors, malformed answers and late answers that carry a value still hold the floor. Any fresh or late answer that differs from the last good read discards it. Only a fully fresh effective read becomes the last good one, so a reuse never extends its age. GitHub still enforces its own rules at merge.

**Each re-read judged on its own time.** A re-read that answered in time is no longer dropped because a sibling read was late.

New audit: `floor-settings-last-good` (each use, with its age and read errors) and `floor-settings-last-good-differed`.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).

## Evidence

The Mini focused route ran lg3 1974bc02 (tree a46717a1) once: unit 1533/1533, integration 47/47, end-to-end 73/73, nothing pending, type check rc 0 (receipt scr-lg3-1974bc02). The micro run lg3m passed 96/96 with type check rc 0.
