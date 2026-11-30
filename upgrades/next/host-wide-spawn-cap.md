# Host-wide spawn cap: one number per machine (CMT-2076, PR A)

## What Changed

- Every instar process on a machine now declares the spawn cap it resolved into `~/.instar/host-spawn-caps.json` (beside the holders file, written only under the holders lock) and enforces the MAXIMUM of the host's live, configured declarations, bounded by a hard ceiling computed from physical memory (`clamp(floor(totalmem × 0.5 / 400 MiB), 4, 64)`; fallback 8). Two agents with different settings (8 and 14 on 2026-11-28) no longer starve each other. (`src/core/hostSpawnDeclarations.ts`, `src/core/hostSpawnSemaphore.ts`)
- A corrupt holders file is never read as an empty set any more: the attempt is refused `holders-unreadable`, the file is quarantined (recovery marker written FIRST, ≤ 3 copies kept), and every admission is refused `recount` until each live participant has re-asserted its slots. Lock-free readers never rename; `peek()` reports `holdersUnreadable`, which the machine-load sampler reads as saturated.
- The reservation is host-wide: reserves are the MAX over live declarations, re-clamped per acquire to the effective cap and the `reserveShare` operating point; one agent switching its reservation off no longer removes the host's reserve. Under OS memory pressure (`warn`/`critical`, read from the server rows) background admission freezes while replies keep their ordinary room.
- `tryAcquire()` returns the refusal reason (`cap-full`, `lock-timeout`, `pressure-frozen`, `lane-ceiling`, `holders-unreadable`, `recount`); `acquire()` keeps its boolean contract.
- `GET /spawn-limiter` is lock-free and reports the host view (`effectiveCap`, `effectiveCapSource`, `ownCap`, `ceiling`, `ceilingSource`, `operatorCeiling`, `ceilingUnreadable`, `pressure`, `reservation`, `declarations`, `setBy`, `aboveCeiling`, `refused`). New `PATCH /spawn-limiter { operatorCeiling }`: a bearer on this machine may only lower the host ceiling (labelled `by: 'agent'`); the console PIN session may lower or clear it. A damaged ceiling file never fails upward: the last known value stays, a cold-started process runs at the floor of 4 and says so (`floor-unreadable`), and the bytes are copied aside.
- A helper or CLI process that reaches the semaphore without server boot joins the shared number too (agent id from `INSTAR_AGENT_ID` / the agent home's name, declared with `source: 'default'`), so the starvation shape cannot persist for current-version helpers. `INSTAR_HOST_SPAWN_SHARED_CAP=off` is the env kill switch.
- An unreadable caps file is quarantined and rewritten with the process's own row; the last-known-good number bridges for two heartbeats while the peers re-declare. Refusals are counted per lane and reason and audited one row per key per minute.
- Config under `intelligence.spawnCap`: `sharedCap` (true; the kill switch), `declarationHeartbeatMs` (60000), `reserveShare` (0.5), `interactiveTurnWindowMs` (1800000, used by PR B). Audit rows in `logs/spawn-cap.jsonl`. Feature ladder entry `intelligence.spawnCap.sharedCap` (finished form), awareness entry "Host spawn cap: one number per machine", four state-registry rows.

## What to Tell Your User

Your agents on one computer now agree on how many AI helpers may run at once: each one shares the number it was given and everyone uses the highest, within what the computer's memory can bear. A reply from one agent no longer waits because another agent was configured with a bigger number. You can lower the whole computer's ceiling from the console's machine care page; only you can raise it back.

## Summary of New Capabilities

- Shared host spawn cap with a memory ceiling, operator override, quarantine-safe holders file, host-wide reserves and pressure freeze.
- `GET /spawn-limiter` host view and `PATCH /spawn-limiter` operator ceiling.

## Evidence

- Unit: `tests/unit/host-spawn-declarations.test.ts` (37), `tests/unit/host-spawn-semaphore-shared-cap.test.ts` (13), `tests/unit/host-spawn-semaphore-quarantine.test.ts` (5); existing `host-spawn-semaphore`, `hostSpawnSemaphore-priority`, `burst-invariant`, `spawn-cap-provider*` suites green.
- Integration: `tests/integration/spawn-limiter-ceiling.test.ts` (7: the acceptance matrix row by row + the host view), `tests/integration/spawn-cap.test.ts` green.
- E2E: `tests/e2e/host-wide-spawn-cap-lifecycle.test.ts` (5: two processes on one host over HTTP, the incident shape fixed, kill-switch negative control, operator ceiling reaching the peer, quarantine + recount).
- Spec: `docs/specs/host-wide-spawn-cap.md` (converged at round 6, approved); PR B (reply-lane rule, capacity-hold notice, Telegram retrier) follows.
