# Train G reduced roster review

Exact source head 564a8d8d8cb32e4800f02a7d3d3431321769c13b over main 71e81f620d96c5d539f352b1b21a157415ad4c80. Members #4391 868d74ec and #4393 920a9d88. #4325 was dropped after a fresh independent review found a project scope issue. No #4394 repair is in this composition.

## Side effects

The Telegram member records timing and bounded event-loop observations at the text egress boundary. Its records omit message content, destinations, URLs, credentials and exception text. It does not change send policy, retry decisions, timeouts, or delivery authority. Missing observations remain unavailable. A network observation is evidence and is not delivery confirmation.

The watchdog member records more context about a git-helper interruption while retaining the existing watchdog decisions. Its diagnostic state and the Telegram timing observations are local to the machine that observes them. Review keeps diagnostic content separate from authority, and the tests should establish unchanged control decisions and guarded handling of optional context.

The carrier adds review evidence and needs an exact Mini run with the rule suite and focused Telegram and watchdog coverage, plus signed full verification. Revert the affected member or the carrier if the runtime effects are unsafe and reverify the retained source.

## Second-pass review

**Reviewer:** Codex independent reviewer (/root/followon_review)

Concurred on all 19 exact incremental paths and the review artifact. Both member trace and artifact pairs are present. The reviewer confirmed that the watchdog still uses its prior control decisions and that Telegram timing observations do not change delivery semantics. Whitespace checks passed. The reviewer did not run tests.
