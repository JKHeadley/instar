# A moved conversation goes on at once

## What Changed

Before: after a move, a message that Codex had begun on the old machine held every later message for up to 15 minutes. After: it is closed as "unknown" when the new conversation starts, and the later messages go on. Whether Codex had it stays readable in the row, and the answer stays on the record of the machine that gave it.

## What to Tell Your User

If a conversation with me moves to another of your machines while I am answering, your next messages are answered without a long wait.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A Codex conversation moved to another machine while Codex was answering. The old machine gave the answer. On the new machine that message still counted as "being answered", and every later message waited behind it. This happened in two of two test moves on 2026-12-25; in the one that was watched to its end the wait lasted 15 minutes. It can only happen where the Codex delivery reader is switched on, which today is no machine in daily use. Changed test file: tests/unit/moved-message-not-blocking.test.ts. On the old code 4 of its 5 cases fail, the ones this change is for; the fifth pins what stays as it was. With the change 115 of 115 cases of nine test files pass: 113 unit and 2 integration. The tests use the real message store and session manager, with a stand-in for the terminal. They do not start Codex and do not move a conversation between two real machines.
