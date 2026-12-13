# Side-Effects Review — Signed Telegram history scroll boundary

**Version / slug:** `telegram-signed-history-boundary`
**Date:** `2026-12-13`
**Author:** `echo (Claude Opus rebuild helper for Project Momentum; rebuild of PR #3936 on main 62c15b6d26)`
**Second-pass reviewer:** `Project Momentum (non-author), review-3936.md, CONCUR for screening`
**Change class:** correction — corrects: observed: a signed device scrolling back in a Telegram conversation got a recent App message (whose Telegram log row had rotated out) on an older page, because the App-store recovery read the newest rows whatever the page boundary — surface: GET /telegram/topics/:id/messages older pages (local and scope=pool) on signed devices
**Side effects:** A recovered message at the exclusive upper time boundary is omitted. The lower cutoff for pooled history is inclusive.

## Summary of the change

The device history join passes the existing page time to the App store's
indexed read. This prevents a recently recovered App message whose Telegram
log row rotated out from reappearing on an older page. For a truncated pool
page, recovered App rows below the most recent truncated peer cutoff are
left out; a row exactly at the cutoff is kept.

Files: `src/core/AppConversationStore.ts` (browse accepts an exclusive
`beforeTime`, applied before the row limit), `src/server/mobileConversationRoutes.ts`
(the join takes `beforeMs` and `notBeforeMs`), `src/server/routes.ts` (passes
the page time and the pool cutoff), and two integration cases in
`tests/integration/mobile-native-conversations-gaps.test.ts`.

## Decision-point inventory

- The App-store time bound on an older page: a row filter, not a gate.
- The pool cutoff on recovered rows: a row filter, not a gate.

No new decision point blocks, allows or authorizes anything.

## 1. Over-block

A store-only row exactly on the upper time boundary is omitted, because there is no
Telegram message ID with which to order it within that instant.

## 2. Under-block

This keeps the existing history cursor and page size. It cannot distinguish
two store-only events at the same cursor timestamp.

## 3. Level-of-abstraction fit

The store applies its own indexed time bound before limiting, so the bound
lives with the query that reads the rows.

## 4. Signal vs authority compliance

The time bound selects rows after existing route authorization. It cannot
grant access to a conversation.

## 4b. Judgment-point check

Not applicable: no judgment point is added. Both bounds are exact time
comparisons on rows the route has already authorized.

## 5. Interactions

Telegram log rows keep their platform-ID tie-break. The existing event
cursor path is left intact.

## 6. External surfaces

The signed older-page response no longer inserts newer recovered rows.
Request parameters and current-page behavior stay the same.

## 6b. Operator-surface quality

Scrolling back in a Telegram conversation keeps moving into older messages
even when the cloud copy of a recent App message has rotated out.

For a truncated peer page, recovered App rows also respect the pool's
existing oldest-covered timestamp. This preserves the cursor boundary
between the two pages while the peer catches up. The same rows can still
appear when the next page covers them.

## 7. Multi-machine posture

Each signed response applies its local App-store join to the requested pool
page boundary. Peer transport is unchanged.

## 8. Rollback cost

Reverting the change requires no data migration.

## Conclusion

A narrow correction to which rows an older page returns. No new authority,
state or transport. Clear for screening; runtime, lint and the integration
cases remain for the screening machine.

## Second-pass review

**Reviewer:** Project Momentum, a non-author.
Reviewed commit 4996a8e2 on parent 62c15b6d, tree e3ae7cce.
Verdict: CONCUR for screening. The reviewer confirmed the exclusive time
applies before the row limit; the existing event cursor path is intact;
local and pooled device reads use that time; the pooled join excludes
recovered rows below the most recent truncated peer cutoff and keeps the
cutoff itself; an app-only row exactly at the upper boundary is deliberately
omitted; main's three extra fixture options remain; the two integration
cases cover strict upper bounds in both scopes and recovery on the next
truncated page. The diff passed the whitespace check. Screen 890 passed with no failures. Keep #3939 separate until its parent
is settled.

## Evidence pointers

- Momentum review: `review-3936.md` (above).
- Rebuild commit: `818a6de1`. The code and tests match the screened commit `4996a8e2`.
- Plain-English overview: `docs/specs/telegram-signed-history-boundary.eli16.md`.

## Seen before

- Searched: main's git log for older-page, history-boundary and recovered-App fixes; open and merged PRs mentioning the Telegram history join and its boundary; the current `joinTelegramHistory` and pool truncation code on main `62c15b6d26`.
- Found: none found on main. PR #3936 (opened 26 November 2026) is this change; open PR #3609 (21 November 2026) moves the Telegram log scan off the request turn and does not touch the App-store join boundary.
- Differs: this applies the page time to the App-store read itself, and the pool's truncation cutoff to recovered rows, which no earlier change did.

## Rebuild of 13 December 2026

Rebuilt from PR #3936 head `75b841883d` onto main `62c15b6d26`. The three source hunks applied cleanly. One test conflict: main added `attachmentBrowse`, `mediaOff` and `beforeRoutes` to the test setup options, and this change adds `meshSignedRead`; all four are kept. No logic was changed from the PR. The earlier decision and trace records named the old base and are not carried. Type check passed on this tree; tests were written, not run, and are the screening machine's to prove.

## Revision r1 (records only, 13 December 2026)

Momentum asked for the missing records. This revision adds the release
note's Change class and Side effects lines, puts this review under the
template's numbered headings (same content), adds the plain-English
overview, cites Momentum's non-author review, and adds a fresh trace. The
commit gate wrote the decision record. No code or test bytes changed from
4996a8e2.
