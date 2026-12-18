## What Changed

The local merge floor reads three GitHub settings on every pass. When one read timed out, every admission and landing was held until a later pass read it: 28 holds on 18 Dec, 52 min 12 s in all, from 53 network timeouts and two unexpected EOFs. Shared outside network latency was seen around 27 of the 28 holds; no single cause is proven. A read that failed on transport alone, with no HTTP answer, is now read once more after a short jittered pause, inside what is left of the same 30 s budget (`src/localVerify/floorGate.ts`). Any other failure holds exactly as before, with its reason, and nothing is admitted or landed on the last settings while a re-read is pending. New audit events: `floor-settings-reread` and `floor-settings-reread-skipped`.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).

## Evidence

On 18 Dec the floor held 28 times (52 min 12 s, median 91 s) from 53 network timeouts and two unexpected EOFs, with no quota answers; shared outside network latency was seen around 27 of the 28 holds. The focused run on the Mini passed unit 1498/1498 in 25 files, integration 47/47 in 5 files and end-to-end 71/71 in 18 files, with type check rc 0, including new tests for the re-read, the skip, a late answer and the hold while a re-read is pending.
