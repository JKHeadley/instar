# Side-Effects Review — a limited inbox read stops once its page is settled

**Version / slug:** `inbox-bounded-read`
**Date:** `2026-12-14`
**Author:** `echo (Echo Bugs, CMT-4301)`
**Second-pass reviewer:** `Claude helper session for Echo Bugs (did not write this change; see below)`
**Change class:** correction — corrects: observed: on 13 Dec 2026 GET /messages/inbox timed out at 30 s on the Studio because every call read and parsed all 20,394 stored envelopes before paging — surface: a session checking its inbox gets its newest messages instead of a timeout

## Summary of the change

Tier 1, one source file. In src/messaging/MessageStore.ts:

- `queryInbox`: with a positive integer limit and a non-negative integer offset, asks `readNewestInboxEnvelopes` for the offset plus limit newest matches; otherwise (no limit, or a negative one that slices from the end) reads the whole store as before. The existing filter and page code then runs on what was read. The sort gains a tie-break: equal createdAt values order by message id, and a createdAt that does not parse ranks oldest (it used to make the comparator return NaN, so its place was arbitrary).
- `matchesInbox`: the same recipient (agent or broadcast), type, priority, unread, sender and thread tests queryInbox applies, as one predicate.
- `readNewestInboxEnvelopes`: lists the store, stats every file in batches of 256, sorts by modification time newest first, reads and parses in batches of 16, keeps matches. After each batch, once it holds the wanted number of matches, it stops if the oldest createdAt in that page is newer than the next unread file's time plus 60 minutes. Harm prevented: a 30 s timeout on every inbox check on a large store.
- `noteInboxSkips`: the existing count-only warning for unreadable files, shared by both scans.

Why the page is the same: a store file is written when its message is created and rewritten (temp file plus rename) on each delivery update, so its time is at or after the message's createdAt. Any unread file is older than the next file in time order, so its createdAt is at most that file's time plus the clock allowance, below the page's oldest. With the id tie-break the full and bounded reads order equal times the same way.

Cost: one stat per file (cheap, no read or parse) plus reads only until the page is settled: about an hour of messages, 80 reads for a page of 10 on a 20,000-file store.

## Decision-point inventory

- Inbox scan, when to stop reading — add — stops only when no unread file can rank in the page; otherwise reads on to the end.

---

## 1. Over-block

Not a gate. The one known difference from a full read: a message whose createdAt is more than 60 minutes later than its file's time (a relayed message from a sender whose clock is more than an hour fast; nothing on receipt rejects a future createdAt) is left off every limited page once an hour of newer files exists, while an unlimited query still shows it. Pool machines keep network time, so this needs a clock already badly wrong. A malformed envelope with no message or delivery field used to make the whole query throw; the bounded path skips it, the full path is unchanged.

## 2. Under-block

Not a gate. A store whose newest files all fail the filter (for example `unread` with every recent message read) reads further, at most the whole store, as today.

## 3. Level-of-abstraction fit

The store owns the read; the route and router are unchanged. The index files (index/inbox.jsonl) were not used: they rotate at 5 MB and do not carry delivery phase updates, so they cannot answer unread.

## 4. Signal vs authority compliance

- [x] No new authority: a read path; what a session is shown is unchanged.

## 4b. Judgment-point check

Deterministic; an unknown time or date reads on.

## 5. Interactions

- MessageRouter.getInbox and the GET /messages/inbox route pass the limit through as before (the route caps it at 200).
- MessageRouter's internal queryInbox calls pass no limit, so they read the whole store as before.
- queryOutbox, stats, retention cleanup and the retry scan keep their own reads.
- The skip-count warning now also counts a bounded scan's unreadable files; a count change between a bounded and a full read can print the warning once more.

## 6. External surfaces

No route, config or state change. The inbox route answers in well under its timeout on a large store.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change.

## 7. Multi-machine posture

Machine-local by design: each machine reads its own message store, as before.

## 8. Rollback cost

Pure code: revert. No state written.

## Seen before

Searched: git log on origin/main for src/messaging/MessageStore.ts; git grep over upgrades/ for "queryInbox", "inbox scan" and "messages/inbox".
Found: 2026-11-27 message-retry-envelope-scan (#3978): made the retry sweep's scan batched and cached, and states "Existing public inbox and outbox queries use their existing implementations". 2026-12-10 timedSync (#4521) and the async batched store reads: moved the inbox read off the main thread but kept reading every file.
Differs: both earlier changes kept the inbox query reading the whole store; this one stops a limited query once its page is settled.

---

## Conclusion

Ready for the non-author read and the screen. Narrow strict tsc on MessageStore.ts and the new test: clean. Hand run on a 20,000-file scratch store: same page as a full read for five filters, 80 to 336 files read instead of 20,000.

## Second-pass review

**Reviewer:** a Claude Opus helper session for Echo Bugs that did not write this change, one round, 14 Dec 2026 03:15 PT; the Chief accepted it as the one non-author read.

One non-author read by a Claude helper session that did not write the change, 14 Dec 2026 03:15 PT: CHANGES NEEDED, four findings, all taken. (1) A negative offset or limit passed through by the route (parseInt keeps -5) gave a different page on the bounded path: now only a positive integer limit and non-negative integer offset are bounded. (2) A future createdAt from a fast sender clock beyond the allowance could drop off limited pages, and the record wrongly said it shows on a later page: the allowance is now 60 minutes and the record states the case as the one known difference. (3) Equal createdAt values could swap places at a page edge because the two paths read files in different orders: the sort now breaks ties by id. (4) An unparseable createdAt made the comparator return NaN: it now ranks oldest in both paths. Confirmed by the reviewer: every store write stamps the current time, restores and copies keep a later time, the stop check against the next file is sound, and every other queryInbox caller passes no limit.

## Evidence pointers

- Handover from the Small Failures session (13 Dec 08:23 PT): timeouts at 07:41 and 07:42 PT, store 20,394 files.
- Tests: tests/unit/message-store-bounded-inbox.test.ts — same page as a full read for six filters; a page of 10 reads under 120 of 400 files; an old message rewritten recently is placed by createdAt; a message stamped 59 minutes after its file time is still found; an unreadable createdAt ranks oldest and still stops early; equal times order by id; a negative limit or offset reads the whole store and gives the old page; empty and missing store. All fourteen cases also hand-run against the compiled store on 14 Dec (the Studio runs no tests outside a booked turn).

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (a read-path change).
