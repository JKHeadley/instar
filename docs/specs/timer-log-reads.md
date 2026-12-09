---
title: Timer paths stop reading the whole Telegram message log
parent-principle: "The User Experience Is the Product — Reachability, Responsiveness, and Coherence Are Sacred"
eli16-overview: docs/specs/timer-log-reads.eli16.md
review-convergence: tactical
approved: true
approved-by: "Echo, build order from the Chief of Staff (message 9c0c5751, 2026-12-08 18:15, rung 2)"
tier: 1
---

# Timer paths stop reading the whole Telegram message log

**Tier:** 1. Two small read reductions on the server's main thread; no data, format or behaviour change.

## Problem

On 2026-12-08 Token Pacing found steady main-thread load on the lead machine's server, read from the running build:

1. The user-intent catch-up, every 30 seconds, called `TelegramAdapter.getLogStats()` only to learn the log's path. That call reads and splits the whole message log (36 MB on that machine) to count lines.
2. The session activity sentinel, every 30 minutes, calls `searchLog({ topicId, since, limit: 200 })` up to twice per session. `searchLog` read and split the whole file each time.

On a disk busy with a full test run, these reads together hold the main thread long enough to stall the server.

## Change

1. `TelegramAdapter.getLogPath()` returns the path without touching the file, and the intent catch-up's `telegramLogPath` uses it. `getLogStats()` is unchanged for its routes.
2. `searchLog` reads the file backwards in 1 MB chunks, the same reader `getTopicHistoryBefore` already uses. It stops when the page is full or, with `since`, after the chunk that first holds an entry older than `since`. The `since` check comes before the topic check, so a quiet topic also stops early. Results, order, filters and the limit are unchanged.

The message log itself is not changed, moved or rotated: it is the owner's history.

## Acceptance

`tests/unit/TelegramAdapter-searchLogTail.test.ts`:
- `getLogPath` matches `getLogStats().logPath` and reads nothing;
- a recent `since` returns only newer entries and reads one chunk, never the whole file;
- an old `since` crosses chunk boundaries and returns every newer entry up to the limit;
- the topic and text filters still apply, and a quiet topic stops at the first chunk;
- with no `since`, the newest `limit` entries come back, and an empty log returns none;
- multi-byte text beyond the first chunk decodes.

## Second change (2026-12-08, Chief message 15df605d)

A capture of the stalled server at 19:15 showed the main thread inside an HTTP request doing a whole-file read. Token Pacing's route table named two:

1. **Text search** (`GET /telegram/search?q=`). A query with few hits read backwards through the whole log. It now stops after the newest 16 MB (`TelegramAdapter.SEARCH_TEXT_BYTE_CAP`). `searchLogWithCoverage` reports `complete`, `searchedBytes` and `totalBytes`, and the route returns them with a plain `note` when it stopped early, so "not in the recent part" is never shown as "nothing". Topic and `since` reads have no cap and behave as in the first change, which matters for ResumeValidator's topic history.
2. **Log stats** (`GET /telegram/log-stats` and the Telegram status row). They read the whole log to count lines. The count is now taken from the newest 1 MB and scaled to the file size, with `totalMessagesEstimated: true`; a log under 1 MB is counted exactly. The field stays a number.

Acceptance, in the same test file: a text search past the cap returns `complete: false` and claims no older match; one that fills inside the cap is complete; a topic read still finds a quiet topic's oldest entry; log stats are exact for a small log, labelled and within 5% for a large one, and never read the whole file.

## Rollback

Revert the one commit. No data or config migration.
