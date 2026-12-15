# Side-Effects Review — The poller-count check sees this machine's Telegram 409 conflicts

**Version / slug:** `nobody-polling-409-evidence`

**Change class:** correction — corrects: CMT-3419 — surface: GET /pool/poller-count and the nobody-polling evaluation read the lifeline's recent-409 evidence instead of a hard-coded false

## What changes
- `src/lifeline/TelegramPollOwnerLease.ts`: three exports beside the poll-owner lease.
  - `conflict409Path` names `telegram-poll-409.json` under the agent's state folder.
  - `write409Evidence` writes the 409 count and the time of the last one (never the token), atomically, best-effort and never throwing.
  - `readRecent409` answers true only for a count above 0 and a time inside the existing two-minute window (`pollDecision.hasRecent409`). A missing, malformed, wrong-version or future-dated file reads false.
- `src/lifeline/TelegramLifeline.ts`: the lifeline writes the evidence on every 409. It writes a count of 0 after a successful reclaim, and on a successful poll when it had a conflict or when this lifeline has not yet written the file. The second case covers a new lifeline: it starts with its count at 0, so its first successful poll also clears a conflict that an earlier lifeline left on disk. It does not clear the file at start-up, only after a successful poll. The writes go through `share409Evidence`, which does nothing when no state folder is configured and never throws into the poll loop.
- `src/server/routes.ts` (`GET /pool/poller-count`) and `src/commands/server.ts` (the 30 s nobody-polling evaluation): `localSaw409` was the literal `false` at both call sites. Both now read `readRecent409(stateDir)`.
- Tests:
  - `tests/unit/TelegramPollOwnerLease.test.ts`: six cases: recent, reset to 0, past the window, missing or bad or future-dated, no token and no temp file, and an unwritable place does not throw.
  - `tests/unit/poll-owner-lease-wiring.test.ts`: the lifeline writes and clears the evidence (including the first-success clear), both server call sites read it, and only the lifeline writes it.
  - `tests/unit/lifeline-poll-start.test.ts`: a new lifeline with a 0 count, facing evidence left on disk, clears it through the real `poll` success path. A new lifeline whose first poll fails without a 409 leaves the evidence in place.
  - `tests/integration/pool-routes.test.ts`: the route reads dual with fresh 409 evidence and returns to ok once the evidence is reset.

## Decision-point inventory
- `evaluatePollerCount` (unchanged) already treats `localSaw409` as ground truth for `dual`. This change only supplies the real value. A `dual` verdict makes `decideNobodyPollingClaim` not claim the poll slot (it claims only on a confirmed `silence`). So the only new behaviour is that a machine whose own lifeline is fighting a 409 never claims the slot, and that the route reports the conflict.

## 1. Over-block
A stale file cannot hold `dual`: the evidence counts only inside the two-minute window that the lifeline's own start decision uses. A successful poll writes 0, including the first poll of a new lifeline that inherited the file (first read by Scaling). A lifeline that dies mid-conflict stops refreshing the file, so its evidence lapses within two minutes. The reset is best effort: the writer swallows a write failure, so a failed clear can leave `dual` until that two-minute expiry. That cost is bounded, and it errs toward not claiming.

## 2. Under-block
- A 409 seen by the server's own adapter (when the server polls without a lifeline) is not recorded. That path has no lifeline, and the lease module already demotes the server when a lifeline polls.
- A machine with no 409 still relies on the heartbeat count, as before.

## 3. Level-of-abstraction fit
The lifeline is the only process that sees the 409. The evidence sits beside the existing poll-owner lease, in the same module, with the same atomic write and fail-open read. The verdict function is unchanged.

## 4. Signal vs authority compliance
Signal only. The file feeds an existing verdict. A true value can only stop a claim (the conservative direction), and a false value is the old behaviour.

## 5. Interactions
- No test mocks the lease module (searched `tests/`). The lifeline already writes the lease in the same state folder.
- The writes happen at most once per 409, and 409 backoff is at least 4 s, plus one reset write per recovery.

## 6. External surfaces
`GET /pool/poller-count` can now return `dual` with a reason naming the 409 when this machine's lifeline is in a conflict. No new route or field.

## 7. Multi-machine posture
Machine-local by design: the file records what this machine's own lifeline saw from Telegram, and each machine's verdict reads its own. Peers' polling is still read from their heartbeats.

## 8. Rollback cost
Revert the commit. The leftover `telegram-poll-409.json` is unread and harmless.

## Self-action
unbounded-self-action: none; none added: the only new action is a small state-file write per 409 or recovery, made by the lifeline's existing poll loop.

## Evidence
- `src/server/routes.ts` on main edb4e3ef: "localSaw409 isn't yet plumbed from the lifeline to the server, so the verdict is driven by the heartbeat pollingActive count here (the 409 cross-check is a follow-up)", and the call passes `false`. `src/commands/server.ts` passes `false` to `evaluateNobodyPolling` too.
- The gap-fix car B leftover list (8 Dec), item 11: "Nobody-polling: `localSaw409` hard-coded false (needs the lifeline to publish its 409 state)".

## Revision note

Revision 3 adds one comment line only: a `@silent-fallback-ok` marker in `write409Evidence`'s outer catch, so the silent-fallback ratchet sees that the three best-effort catches there (mkdir, outer, unlink) are deliberate. No code changes. A failed write is still warned and reads as no 409.

## Seen before

Searched: localSaw409 | poller count 409 | lifeline 409 evidence (git log -S on src at main edb4e3ef, open PRs with 409 in the title, 2026-12-14)
Found: 2026-11-16 and 2026-11-18, the poller-count verdict and its localSaw409 parameter arrived with the hard-coded false at both call sites; no open pull request touches it
Differs: the lifeline now publishes its 409 state and both call sites read it

## Second-pass review

**Reviewer:** Scaling the Test Line, an independent session that wrote none of this change, 14 Dec 2026: first read HOLD on 885c3404 (a new lifeline's first successful poll left an earlier lifeline's conflict on disk), fixed in revision 2; CONCUR on revision 2 f38633d4 by static inspection. The first successful poll clears inherited conflict evidence, a failed network poll preserves it, and dual vetoes a claim. Advisory, recorded under Over-block: the reset is best effort. No suites run by the reviewer.
