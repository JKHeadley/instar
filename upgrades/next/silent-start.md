# A Codex session started without a text accepts its first message

## What Changed

Before: the first message to a silently started Codex session was refused for good. After: it is typed once at the ready prompt. A session with a start text, a resumed session, another engine and a machine with the reader off behave as before.

## What to Tell Your User

A Codex conversation that I open without a first message now takes your first message.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-27 a Codex session that was started without a text refused its first message. Codex writes its transcript with its first turn only, and with the delivery reader switched on a message is accepted only if that transcript exists or the text was handed over at the start. A silent start hands over none, so the session could never take a message. New file tests/unit/codex-silent-start-first-message.test.ts with six cases (typed once with the next message waiting behind it; refused while Codex starts and taken afterwards; broken off, answered with no and never typed again; typed again in the same conversation after a server that ended before the submit; started again for a person who writes too early; unchanged without the mark or with the reader off) and one case in tests/unit/interactive-session-pin.test.ts for who gets the mark. On the code before this change exactly the 6 new or changed cases fail, all on what they check; the 29 others of the two changed test files pass. With the change, joined with main of 2026-12-27, all 35 pass, the ratchets 141 of 141, and altogether 236 test files with 3664 of 3667. The 3 others need a speech program that the test machine lacks, so they were skipped there. Types of the whole program are green, and all 58 lint steps passed. The cases use the real session manager and the real message store, with a stand-in for the terminal. A real first message to a real session follows after the installation.
