# Side-Effects Review — Telegram replies carry the agent message they answer (CMT-2681)

**Version / slug:** `telegram-reply-quote`
**Date:** `2026-12-08`
**Author:** `echo (echo-gap-fixes-go-live)`
**Second-pass reviewer:** `echo-bugs-codex-sessions-refuse-agent-me (peer session), 8 Dec 2026 22:52 PT, CONCUR`
**Change class:** `correction — corrects: observed: a Telegram reply to an older agent message reached the session as a bare line, because the adapter kept only the replied-to message id and never its text — surface: Telegram inbound session text`

## Summary of the change
When a person replies in Telegram to one of THIS bot's own messages, the adapter puts a bounded quote of that message (text or caption, whitespace collapsed, at most 300 characters) into `metadata.replyToText`. `sessionTextFor` in server.ts prefixes the session text with `[replying to your earlier message: "…"]` through a new helper `withRepliedAgentMessage` in platformMediaForSession.ts. The message `content` is untouched, so the "yes" topic-profile confirmation, slash commands and the emergency-stop check see exactly what they saw before. Five files, +87/-3, two unit tests. The harm it closes: the agent answers the wrong message to a human.

## Decision-point inventory
None added. The quote is context for the session, never authority: nothing branches on `replyToText` except the text prefix.

## 1. Over-block
No issue identified. Nothing is refused or dropped; a reply with no own-message quote is delivered exactly as before.

## 2. Under-block
Messages that wait in the inbound queue, arrive while a session is starting, or go through the lifeline forward fallback build their session text from the stored message and carry no quote. That is today's behaviour, not a regression. A reply to another person's message is deliberately not quoted.

## 3. Level-of-abstraction fit
The adapter is the only layer that sees `reply_to_message`; the session-text builder is the only place the session's input is shaped. The quote is filled at the first and applied at the second.

## 4. Signal vs authority compliance
Signal only. The quote informs the session; no gate reads it.

## 5. Interactions
Only the bot's own messages are quoted (sender id must equal the id in the bot token), because the credential masker covers only the new message: quoting a person's earlier message could re-send a secret they typed, and quoting another bot could inject its words. If the token is missing or not numeric, nothing is quoted. `content` is untouched, so confirmations, commands and the stop check are unaffected.

## 6. External surfaces
None outward. The quote goes only into the agent's own session input; it is the agent's own earlier words, already sent to that person in that topic.

## 7. Multi-machine posture
Machine-local by design for the same reason the adapter is: the quote is computed from the Telegram update on the machine that receives it and travels inside that message's metadata. No new state.

## 8. Rollback cost
One revert. No config, no migration, no stored state.

## Second-pass review
**Reviewer:** echo-bugs-codex-sessions-refuse-agent-me (a peer session, not a subagent of the author), harm-only, CONCUR at tree 0cdb91c3, 22:52 PT 8 Dec (message 588cf7a6). Checked: only the bot's own message is quoted (is_bot true AND sender id equals the bot token id; a person or another bot returns null, both tested); content is untouched (the quote is only in metadata.replyToText and the session text); bounded to 300 characters. Noted, not a harm: if the bot token were a vault pointer object rather than a string, nothing is quoted (the safe side).
