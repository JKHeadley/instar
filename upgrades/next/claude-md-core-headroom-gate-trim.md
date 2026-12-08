<!-- bump: patch -->
## What Changed
The always-loaded CLAUDE.md core had 2,005 characters free on main, 5 above the 2,000 floor in the core headroom test. Any change that added a core row failed after its full test run.

The Outbound Message Gate section is now split:
- **The core keeps** the gate, a short "Nudges and walls" paragraph and the two lines on asks and page referrals. The paragraph says: file-path feedback is always a nudge, other checks are nudges only where the advisory migration is live (`tone-gate-blocked` means this install blocks), revise or override with a reason, never drop or loop, and two walls (a live credential, the self-stop family B15–B19) take no override.
- **The new reference section** "Answering an outbound-gate nudge (comply, or override with a reason)" holds the full override rules unchanged. That covers the metadata fields, the relay-script flags that go before the topic id, and how to tell whether nudges are live. It lands in the messaging reference file.

Each moved rule appears exactly once in the full document, so no CLAUDE.md migration appends a second copy. The Codex and Gemini copies still receive the full rules, because they mirror from the full document.

## What to Tell Your User
Nothing changes in how your agent behaves. Its always-loaded instructions had almost no room left, which would have stopped the next improvements from shipping. Some how-to detail moved to a reference file it reads when needed.

## Summary of New Capabilities
No new capability.

## Evidence
Measured with the headroom test's own computation (the canonical document after an update, rendered as the core) on main 0bb3cc33: 81,995 characters with Telegram on (2,005 free). After the change: 79,367 (4,633 free); with Telegram off, 77,038 (6,962 free). A unit test checks both sides: the send-time rules stay in the core, the mechanics are absent from it, each moved rule is in the full document once, and it lands in a messaging reference file.
