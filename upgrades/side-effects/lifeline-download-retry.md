# Side-Effects Review — lifeline retries Telegram downloads and records the file id of a failure

**Version / slug:** `lifeline-download-retry`
**Date:** `2026-12-11`
**Author:** `Echo (Echo Bugs session)`
**Change class:** correction — corrects: observed: on 11 Dec 2026 15:09 PT an owner photo sent to the agent was lost: the lifeline log shows one 'Failed to download photo: TypeError: fetch failed', the download is tried once, and no Telegram file id is kept, so recovery needed a forward of the message — surface: TelegramLifeline photo and document downloads
**Second-pass reviewer:** `independent reviewer subagent (see below)`

## Summary of the change

New `src/lifeline/telegramDownloadRetry.ts`. `downloadWithRetry` wraps the existing `retryWithBackoff` with 3 attempts, 1 s base, doubling. Telegram 4xx other than 429, and "getFile returned no path", are terminal. `recordDownloadFailure` appends `{at, kind, messageId, topicId, fileId, fileName?, error}` to `<stateDir>/telegram-download-failures.jsonl` (mode 0600). Bot tokens are redacted from the error, and it never throws. `TelegramLifeline.handlePhotoMessage` and `handleDocumentMessage` wrap their download calls and record a final failure. Every other behaviour is unchanged: the placeholder text, the forward and the queueing.

## Decision-point inventory

- Whether a failed download is tried again: a deterministic rule on the error, invariant.

## 1. Over-block

None. Nothing is refused that was allowed before.

## 2. Under-block

A permanent failure that shows as a network error (for example, the Telegram API unreachable for minutes) still fails after 3 s of backoff plus three fetch attempts. It is then recorded, not lost. These fetches set no overall timeout (only the 5 s connect limit applies), so a stalled body could already hang the poll loop before this change; with retries that can now happen up to three times. That gap is older than this change and is not widened in kind. The server-side `TelegramAdapter` download (used when the server, not the lifeline, polls) is not changed. It already tells the person "Try sending it again". It is listed as a follow-up, not hidden.

## 3. Level-of-abstraction fit

The change reuses the lifeline's own `retryWithBackoff`, which was written to be reused by "other lifeline call sites that currently give up on the first failure".

## 4. Signal vs authority compliance

No authority. Mechanics only.

## 5. Interactions

- **Latency:** a failing photo now delays that message's handling by 3 s of backoff plus up to two more fetch attempts before the placeholder is forwarded. A successful first attempt is unchanged.
- **Ordering:** the handler is awaited as before, so the order of messages is kept.
- **The ledger:** a new append-only file with no reader yet. An agent recovers a file from it by calling getFile with the recorded id. It grows one line per final failure, which is rare.

## 6. External surfaces

One new state file, `.instar/telegram-download-failures.jsonl`, machine-local. It holds Telegram file ids, which are useless without the bot token, and that token is never written.

## 7. Rollback cost

Revert the two source files. The ledger file can stay; nothing reads it.

## Multi-machine posture

The ledger is machine-local: machine-local-justification: physical-credential-locality. It is written where the failed fetch happened: by the machine whose lifeline holds the Telegram poll. The bot token itself is synced across machines, so any machine could read it; the ledger is a local recovery record of that machine's own failures, not shared state.

## Second-pass review

**Reviewer:** independent non-author reviewer subagent (fresh context, did not write the change), 2026-12-11 15:19 PT: CONCUR. Checked: topicId, photo and doc in scope; thrown message formats match the terminal check; onRetry reports attempts 2 and 3; placeholder, forward and queueing unchanged; files are written only after the full body arrives, so a retry leaves no partial or duplicate file; handlers are awaited in the poll loop, so order holds; no bot token reaches the ledger or the new warn lines; every test assertion traced and expected to pass. Two wording nits, both fixed above: the latency bound, and the multi-machine reason.
