# Side-Effects Review — app and web origin line on agent messages

**Version / slug:** `app-origin-line`
**Date:** `2026-11-28`
**Author:** `echo (Telegram Parity, after the owner asked on 2026-11-28 why app messages lack Telegram's origin line)`
**Second-pass reviewer:** `independent read-only reviewer (see the Second-pass review section)`

## Summary of the change

The device history reads (`GET /mobile/chat/app/:key/messages`, `GET /telegram/topics/:id/messages` for a device or with `includeOrigin=1`, and the Slack conversation read) already put an `origin` row on every agent message: machine, harness and model with their statuses, and the display switches. A live read on the Studio for the Windows App topic showed `Mama PC`, `Codex` and `gpt-6.2-sol`. The apps never showed it, and the row could not say "automation", which the Telegram footer prints for server automation.

This change adds two fields to that row in `src/messaging/messageOrigin.ts`: `kind` (from the recorded `producerKind`) and `line` (`deviceOriginLine`, the Telegram footer's wording built from the row and this machine's display setting). The routes pass the agent name (`config.projectName`) so the line starts with it, as the Telegram and Slack footers do. A peer's `kind` is kept when it is a known value; a peer's `line` is never passed on, only rebuilt here.

## Decision-point inventory

None that judges anything: `deviceOriginLine` is presentation, deterministic, and fails to `''`.

## 1. Over-block

Nothing is refused. A line with a control character or an over-long part becomes `''` (show nothing), as the Slack footer already does.

## 2. Under-block

Not applicable.

## 3. Level-of-abstraction fit

The line is built next to the row it describes and the Slack footer it mirrors; clients show it as is instead of each re-deriving Telegram's wording.

## 4. Signal vs authority compliance

- [x] Display data only; it grants nothing. `originVerified` (operator-message trust) is untouched.

## 4b. Judgment-point check

None.

## 5. Interactions

- Older apps ignore unknown fields. The fields are additive.
- Tests that compare the whole origin row exactly were updated (`tests/unit/messageOrigin.test.ts`, `tests/integration/message-origin-all-platforms.test.ts`, `tests/e2e/message-origin-all-platforms-alive.test.ts`).
- Machine label: the row's machine value is the recorded machine name; the Telegram footer prefers the producer's `originMachineName`. For records made from a Telegram producer these are the same name.

- Peer rows: every read path that carries another machine's rows re-checks `origin` and rebuilds `display` and `line` here: the app pool read (`sanitizePeerMessage`), and the Telegram pool page and its row continuation (`routes.ts`). The continuation passed a peer's origin through unchanged before this change; with a displayable `line` that would have let a peer put its own text under a message, so it now re-checks. The Slack holder read-through is the exception: it forwards the holder's rows as built, `line` and `display` included, because rewriting them would break the change-feed row hashes the holder computed; the holder is one of the agent's own machines, reached only for the owner's phone, and its `display` bits already passed through this way.
- The Telegram row continuation now returns origin only on a device read or with `includeOrigin=1`, the same opt-in as the page read (before this change it passed a peer's origin to any caller).
- Rolling upgrade: a row from a peer on an older version has no `kind`, so an automated message from that peer reads without "automation" until the peer updates.
- On the Slack holder read-through, the line follows the holder's display setting, not this machine's, exactly as the `display` bits already did.
- Known differences from the Telegram footer, kept on purpose: the line uses the agent's current name (a renamed agent shows its new name on old messages, where Telegram's footer keeps the name it was sent with), and it is built from the row's fields, so it shows the same machine status and harness name the row already reports to the app.

## 6. External surfaces

The phone and web chat reads gain two fields. Nothing changes on screen until Apple (native, target 2026-11-30) and Dashboard makeover (web, 2026-11-29) display them.

## 6b. Operator-surface quality

The visible line is the client's work; this change makes the text identical everywhere.

## 7. Multi-machine posture

Each machine rebuilds the line from its own display setting, the same rule `display` already follows.

## 8. Rollback cost

Revert the commit; the fields disappear and clients fall back to building the line from the fields.

## Evidence pointers

- Studio, 2026-11-28 14:50 PT: `GET /telegram/topics/144319/messages?includeOrigin=1` agent rows carry machine `Mama PC`, harness `Codex`, model `gpt-6.2-sol`.
- Telegram footer rules: `src/messaging/telegram-origin/OriginPresentation.ts` `originFooter`; the parity test compares both functions at five display settings, for a session and for automation.

## Second-pass review

**Reviewer:** Codex CLI (`codex exec --sandbox read-only`), a different model family from the author, no author context, on the uncommitted tree, 2026-11-28.
- Round 1, NOT CONCUR. Blocking and fixed: the Telegram row continuation and the Slack holder read-through passed a peer's origin through unchanged (a peer could set the displayed line); line separators and C1 controls could split the line. Kept on purpose and recorded in section 5: the current agent name, and building the line from the row's fields.
- Round 2, NOT CONCUR. Fixed: the continuation ignored the `includeOrigin` opt-in; the control-character test now asserts the row survives with an empty line. Recorded, not changed: a stale line through the Slack `knownRows` path after a display change (the same as the existing `display` bits), and no "automation" on rows from a peer that has not updated yet.
- Round 3, NOT CONCUR. Fixed: U+061C (a direction mark) now also blanks the line; a peer row that is not recorded always reads `kind: 'unknown'`; the Slack and Telegram integration reads now assert the line, so dropping the agent name on those routes fails a test. Review stopped after round 3: every blocking finding is fixed, and the remaining items are the recorded limits in section 5.
- Round 4, NOT CONCUR, one blocker: the continuation read `m.fromUser` on a peer entry that may be null, which would answer 502 and drop the valid rows. Fixed: non-object entries are skipped first, as the pool page read already does. Round-3 fixes verified by inspection.
- Round 5, NOT CONCUR, one blocker: a continuation agent row whose peer sent no origin got none, while the pool page gives the same row the `other-machine` fallback. Fixed: every opted-in agent row of the continuation goes through the same check and fallback as the page read. The null-entry fix was verified.
- Round 6, NOT CONCUR. Fixed: invisible direction marks (U+061C, U+200E, U+200F) are now dropped instead of blanking the line, so a nickname Telegram accepts still shows; the Slack holder read-through gives every agent row the check-or-fallback origin, even when the holder sent none, and drops origin from non-agent rows. Review stopped after round 6 under the Chief of Staff's stop rule: each later round found a smaller edge, every blocker is fixed, and the remaining items are recorded limits.
- Round 7, NOT CONCUR, one blocker: an observed harness id of `constructor` resolved to an inherited Object member, which the new line formatter would have called `.replace()` on (a crashed history read). Fixed: the harness name lookup reads own keys only, and the line formatter accepts only string values; test added. Non-blocking, recorded: the Slack holder integration test checks text only; the rebuild is covered at the unit level (`validateDeviceOriginRow`).
- Round 8, NOT CONCUR, one blocker: rewriting the Slack holder's rows on the reading machine broke the change-feed contract (the rows no longer matched the holder's `rowHashes`). Fixed by reverting that rewrite: the holder's rows are forwarded as built, as before this change, and the section 5 notes say so.
- Round 9, NOT CONCUR, one blocker: a non-string `projectName` in config would make the line formatter throw on a history read. Fixed: the formatter returns '' for a non-string agent name; test added. The spec now names the Slack holder exception.
- Round 10, CONCUR on the whole change (`git diff 4057aaf05`, committed plus staged): no new blocking defect. Non-blocking: no route-level test of the Telegram continuation's `includeOrigin` gate and receiver-side display; the formatter-level tests cover the rebuild.
