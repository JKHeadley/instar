# Side-Effects Review — desktop broker names a replay refusal

**Version / slug:** `desktop-broker-replay-message`
**Date:** `2026-11-29`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (diff only, no author context)`
**Tier:** 1 (error text only; a revert fully undoes it). Size: 1 source file, 1 test file; about 50 lines.

## Summary of the change

`DesktopMeshBroker.post` (src/server/DesktopMeshBroker.ts) turned every non-OK, non-503 answer from the target into "Remote desktop request was refused by the target." Now, for a 403 only, `isReplayRefusal` sniffs the body: it needs the whole body within 1 KiB (a longer body is not the receiver's short answer and keeps the generic text), makes at most 64 reads and skips empty chunks, waits at most 1 s, decodes it as strict UTF-8 (invalid bytes keep the generic text), parses it as JSON and matches only when the `error` field starts with exactly "Anti-replay check failed: " and has a non-blank reason after it (the receiver's own answer, src/server/machineAuth.ts lines 313 and 351: a sequence at or below the last seen, an expired timestamp or a reused nonce). Then the error is the fixed `DESKTOP_REPLAY_REFUSED` sentence. It is a diagnostic signal naming the check whose answer came back, not a statement that the request was otherwise acceptable: in src/server/machineAuth.ts the binding check runs before the anti-replay answer, and when binding fails the receiver may still answer with the anti-replay body, so this message does not imply binding passed. Accepted chunks are copied, so a small view cannot pin a larger allocation. Getting the reader, the read and the cancel are all inside the fallback; the cancel is started but never awaited, and a late read error is swallowed, so a stalled or failing body cannot hold the broker. Any other status, an unreadable, cut or non-JSON body, or another 403 reason keeps the old text. The signing and sending of the request are unchanged; they are CMT-103's (#4164, already on main), and this diff does not touch them.

## Decision-point inventory

No gate or decision changes. The same requests fail in the same cases; only the message differs.

## 1. Over-block

None.

## 2. Under-block

None. A replay refusal still fails the request exactly as before.

## E2E pairing

Exempt (marker in src/server/DesktopMeshBroker.ts): the change only selects which fixed error sentence a failed request shows. It adds no route, status code, signing or admission behaviour, so an e2e test that boots the server would assert only a string; the behaviour is covered through `DesktopMeshBroker.begin` with real `Response` bodies in tests/unit/desktop-mesh-broker.test.ts.

## 3. Level-of-abstraction fit

The broker is where the target's HTTP answer becomes the front's error text, so the distinction belongs there.

## 4. Signal vs authority compliance

Not a decision point (see docs/signal-vs-authority.md).

## 5. Interactions

The body is sniffed only on a 403: at most 1 KiB kept and 1 s waited, cancel not awaited; a 403 can now take up to 1 s longer to report. The text never includes the target's message, only the fixed sentence, so nothing from the target reaches the viewer. CMT-103 (#4164, now on main) replaces how `post` signs and sends the request through `signedDesktopPeerFetch`, and leaves this error-text branch (the `if (!response.ok)` block in `post`) unchanged. `signedDesktopPeerFetch` verifies a signed sequence refusal from headers only, retries once with a fresh signature when its retry guards allow it, and returns the final response with its body untouched; so this sniff reads the FINAL answer. The replay sentence appears only when that final answer is still the anti-replay refusal (after CMT-103's one retry, where it applied).

## 6. External surfaces

The viewer's status line can show the new fixed sentence when a session is being opened or a remote machine's locked-screen settings are changed (those routes forward the broker's message); status, resume and ticket keep their own fixed errors.

## 7. Multi-machine posture

Front-side only; receivers unchanged.

## 8. Rollback cost

A plain revert and patch release.

## Second-pass review

Independent reviewer (codex CLI, a different model family; diff only, no author context), 2026-11-29, eight rounds. Rounds 1-7 DO NOT CONCUR, each fixed in this change: unbounded chunk retention and an awaited cancel; a substring match on any body; too-specific wording and overstated notes; a valid JSON prefix accepted at the cap; the missing `: ` delimiter; reader acquisition outside the fallback; empty chunks spinning the read; a small view pinning a large allocation; lenient UTF-8 decoding; a bare or whitespace-only reason matching; tests that could hang or did not assert cancel ran; viewer surfaces described too broadly or too narrowly. Round 8 CONCUR; its one copy edit is applied. After the change was moved onto main containing #4164 (CMT-103) and #4168, rounds 9-11 found only notes issues (the final response after the conditional retry; stale receiver line numbers; a stale sentence about CMT-103), all fixed; round 12 CONCUR on this tree; round 13 CONCUR on the E2E-PAIRING exemption. Focused test on this tree: 23/23 (tests/unit/desktop-mesh-broker.test.ts, Node 24.14.1).
