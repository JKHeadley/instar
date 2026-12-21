# A Restarted Session Is Not Sent Straight Back to a Nearly Full Account

**Change class:** correction — corrects: observed: a topic session moved off one subscription account by the proactive swap was recreated about an hour later on the account it had been moved off, with no swap record for that second change — surface: a recreated interactive Claude session that resumes the same conversation keeps its previous account while that account is eligible and measured under the running proactive swap line and the normal pick is at that line

## What this is

Instar runs each conversation under one of several subscription accounts. It places new work on the account whose weekly limit resets soonest, so no room goes unused. On agents where it is turned on, a proactive mover watches each running conversation's account and moves the conversation to another account when its account reaches about 80% of its limit. Sometimes a conversation's session is recreated, after a restart, a crash or a settings change. The account chooser then picks again from scratch and accepts any account below about 90%. So a conversation just moved off an account at 85% could be put straight back on it, and then moved again: a silent move with no record and another restart of the conversation.

## What changes

- When a session is recreated to continue the same conversation, on a machine where the mover is running, Instar checks whether the chooser's normal pick is at or above the mover's line.
- If it is, and the conversation's previous account still passes every usual check and reads below the line, the previous account is kept.
- In every other case the pick is exactly as before, soonest reset first. A brand-new conversation, an agent without the mover, and a machine that has not started the mover yet are unchanged.
- The detailed placement log marks every kept pick, and every offered but refused one, so both can be counted.

## Known limits

The sequence was reproduced in a test with real account records but not replayed on a running agent. It only helps when the session keeps its name and resumes the same conversation. Codex accounts are not covered. A conversation moved to another machine does not carry its previous account there.

## How to undo it

Revert the change. There is no setting or saved state to repair.

## Seen before

- **Searched:** main's history and source for how a recreated session picks its account, the proactive mover's line and the shared placement decision.
- **Found:** the shared window-aware account choice on 2026-11-22, the rule that a session never starts on another framework's account on 2026-11-28, and two Fable fixes on 2026-12-11 and 2026-12-12; none of them remembers the account a conversation was last moved to.
- **Differs:** this is the first time the chooser looks at the conversation's previous account, and only against the mover's own line.
