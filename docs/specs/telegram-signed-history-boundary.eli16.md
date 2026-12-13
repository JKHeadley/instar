# Older Telegram history pages stay older — Plain-English Overview

> The one-line version: when you scroll back in a Telegram conversation on a signed device, an older page no longer pulls in a newer message.

## The problem in one breath

A conversation's history is shown a page at a time. Scrolling back asks the server for "the messages older than this time". Most messages come from the Telegram log the agent keeps. That log is trimmed over time, so a few recent messages sent from the Instar app are recovered from a second place, the app's own message store. The recovery read always took the newest app messages, whatever page was being asked for. So a page that should hold only older messages could get a recent app message mixed in, and scrolling back looked out of order.

## What already exists

- **The Telegram log** — the main record of each conversation. It is trimmed, so old entries rotate out.
- **The app message store** — a separate store of messages sent from the app. It fills gaps when a log entry has rotated out.
- **Pooled history** — when the agent runs on several machines, one page can combine rows from each machine. If a machine has more rows than fit, its part is cut short, and the page records the oldest time it really covers.

## What this adds

The recovery read now uses the same time limit as the page. An older page asks the app store only for messages strictly older than the page's time. For a pooled page that was cut short, recovered app messages older than the covered time are left for the next page, so they do not jump ahead of messages another machine has not sent yet.

## The safeguards

- Nothing about who may read a conversation changes. The limit only narrows which rows an already-allowed request returns.
- The first page, the request format and the page size are unchanged.
- One known edge: an app-only message at exactly the page's time is left out, because there is no Telegram message number to order it within that same instant.
- Undoing the change needs no data clean-up.
