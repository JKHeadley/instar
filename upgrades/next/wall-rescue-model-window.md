<!-- bump: patch -->
## What Changed
The usage-wall rescue (the part that moves a stopped conversation to another subscription account when its account hits a usage limit) now understands the Fable model's own limit. Before acting, the rescue checks the account's latest reading to confirm the limit is real. That check looked only at the 5-hour and weekly limits. A Fable conversation can stop at "You've hit your Fable limit" while those two still have room, so the rescue decided the account was fine and left the conversation stopped until the Fable limit reset, which can be most of a day away. Now, for a conversation running a Fable model, a full Fable window counts as the limit being real, and the conversation is moved. A conversation on another model (Sonnet, Opus) is never moved because the Fable window is full, since that limit does not stop it. A Fable reading the account could not measure is not counted. The standby message ("being moved") follows the same rule.

## What to Tell Your User
If a conversation of yours stopped on the Fable usage limit, it could sit stopped for most of a day even though other accounts had room, because your agent thought the account was still fine. Now it moves to an account with room and carries on by itself within a few minutes. Conversations on other models are not affected. You do not need to do anything.

## Summary of New Capabilities
No new capability. The existing usage-wall rescue now recognises the Fable limit for conversations that use Fable.

## Evidence
On 11 Dec 2026 the Chief of Staff conversation stopped at its Fable limit at about 14:21 PT. The rescue's own status read it twice, at 14:25:58 and 14:37:56, and refused both as source-not-walled. The account's reading was weekly 82% and fable 100%, with both resetting the next day at 12:59 PT. The conversation was moved by hand at 14:39 and carried on. New unit tests cover both sides. A Fable session with a full Fable window and weekly under the line is moved. Sonnet, Opus and unknown-model sessions on the same account are not. A Fable window with room, or an unmeasured one, is not counted. A full weekly window still counts for every model. The standby wording agrees with the move.
