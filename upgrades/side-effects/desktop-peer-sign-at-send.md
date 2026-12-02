# Side-Effects Review — desktop availability probe signs at send time

**Version / slug:** `desktop-peer-sign-at-send`
**Date:** `2026-11-29`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (diff only, no author context)`
**Tier:** 1 (narrow bug fix; a revert fully undoes it). Size: 2 source files, 1 test file; about 100 lines.

## Summary of the change

`fetchDesktopPeerOverRopes` (src/server/desktopPeerRopeFetch.ts) tries each route to a peer in order. Callers passed headers signed once, before the loop. With a dead first route, the loop spent up to `connectCheckCapMs` (1 s) on a connect check and only then sent the old signature on the next route. The receiver keeps a per-machine sequence watermark (NonceStore), and the sender emits about 10 signed requests a second to that peer, so later-signed requests arrived first and the probe was refused: `Anti-replay check failed: Sequence X <= last seen Y`.

Changes:
- `src/server/desktopPeerRopeFetch.ts`: new optional `initAtSend`. When set, the init is built lazily, once, immediately before the FIRST fetch (after any connect check, which never sends the request) and reused unchanged on every later rope. The header comment explains both modes.
- `src/server/AgentServer.ts`: the availability probe (`desktopProbePeer`, POST /api/desktop/availability) passes only `initAtSend` (no up-front signature). `init` becomes optional when `initAtSend` is given; every existing caller still passes `init` and behaves exactly as before, and a call with neither refuses before any fetch.
- Setup (`/api/desktop/setup`) and `DesktopMeshBroker` are unchanged.

## Decision-point inventory

No gate, block or allow decision is added or changed. The receiver's checks are untouched.

## 1. Over-block

None added.

## 2. Under-block

Run-at-most-once is preserved: once a fetch has been attempted, every later rope carries the same signature, so if a "never reached a server" judgment is wrong the receiver's nonce check refuses the second copy, as before. (A first review round flagged that the probe has idempotent-but-real side effects, such as `MacDesktopHost`'s kept-helper failure counter; this design never lets a duplicate run, so that concern does not arise.)

This change removes the delay the sender added between signing and sending; it cannot remove ordinary in-flight reordering between concurrent requests, nor a fetch-then-retry on another rope (which reuses the signature and can still be overtaken). The rate of signed traffic to a peer and the generic retry after a signed refusal are handled elsewhere (the Studio live-tail flood fix #4151, and Post-Mortem's CMT-103, which lists this call site).

## 3. Level-of-abstraction fit

The fix sits where the delay is introduced (the route loop), as an option, so existing callers behave exactly as before.

## 4. Signal vs authority compliance

Not a decision point (see docs/signal-vs-authority.md).

## 5. Interactions

The probe signs exactly once per call that reaches a fetch, and not at all when no route is admissible or reached. Post-Mortem's coming `signedDesktopPeerFetch` wrapper keeps passing `init` and composes unchanged (confirmed by Post-Mortem, 2026-11-29 bee5075c); it rebases onto this change.

## 6. External surfaces

None. The request on the wire is the same shape, signed later.

## 7. Multi-machine posture

Affects any machine acting as a desktop front checking peers. Receivers are unchanged, so mixed versions interoperate.

## 8. Rollback cost

A plain revert and patch release. No state or config.

## Second-pass review

Independent reviewer (codex CLI, a different model family; diff only, no author context), 2026-11-29, four rounds. Rounds 1-2 DO NOT CONCUR on an earlier per-route re-signing design: the probe is not strictly idempotent (kept-helper failure counter, locked-grant cleanup), so a duplicate run could matter; the design was changed to sign lazily once at the first send and reuse it. Round 3 DO NOT CONCUR: the probe still signed an unused up-front init; removed. Round 4 CONCUR; its minor notes (a callback-only test, one test title, "after any connect checks" wording) are applied in this change.
