<!-- bump: patch -->
# A machine takes over a lapsed lead only with a witness

## What Changed

A machine that is only a reserve can now be allowed to take over safely. It does so when the leading machine has been gone for a while and either another machine confirms that nobody leads, or Telegram shows that messages have been waiting for five minutes. It is off unless it is switched on for a machine.

## What to Tell Your User

If I run on several machines, a reserve machine can step in when the main ones lose power, without the risk that two of them answer you at the same time.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026 both leading machines lost power at 18:12, and nobody led for about 11 minutes although three more machines were running. That Telegram can be asked without disturbing the reader was measured the same evening: 12 questions beside an open reader on each of two test bots, and the reader ran its full 20 seconds; a second reader threw the first one out at once.
