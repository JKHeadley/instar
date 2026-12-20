<!-- bump: patch -->

## What Changed

The reply scripts for Telegram, Slack, the Instar app, WhatsApp and iMessage previously used only the copy of the agent's server password that a session received when it started. If that password was changed, every session that was already running could no longer reply to anyone. Each script now asks the agent's locked store for the current password in two cases:
- when it has none;
- when the server refuses the old one with its "unknown password" answer, which happens before anything is sent.

In the second case it then sends once more. It never retries after any other answer, a timeout or an unclear result, so a message cannot go out twice. Sessions that are started without a password on purpose never fetch it, and neither do sessions serving a specific person or a shared place. The password is fetched only for the agent's own server. Narrow, limited keys are never swapped for the full password.

Slack, the app, WhatsApp and iMessage also stop putting the password on curl's command line; it now travels on a private channel, as it already did for Telegram. iMessage's one-time send confirmation code moves off the command line the same way. Agents that are already installed get the new scripts through the normal update.

## What to Tell Your User

Nothing changes in normal use. After a password rotation, conversations that were already running keep answering, so you no longer have to restart them.

## Summary of New Capabilities

None. This is a correction to existing reply behaviour.

## Evidence

On 18 Dec 2026, on one of our machines after an auth-token rotation:
- a reply from a session started before the rotation returned HTTP 403 "Invalid auth token";
- with the session token unset, it returned 401;
- reading the value in process from the vault succeeded.

tests/unit/reply-scripts-vault-fallback.test.ts covers all five templates against a stub server and a stub vault reader. The same cases passed as a shell-level harness, 36 of 36 for each template. After the change went live on one machine, a stale-token reply went through on a single retry. The unchanged templates fail it: 5 failures for Telegram, and 18 each for Slack, WhatsApp and iMessage.
