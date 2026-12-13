<!-- bump: patch -->
## What Changed
The check that stops your agent from telling you "nothing was found" without looking harder no longer runs on messages between your agent's own sessions. It still runs on every message to a person. A session reporting a plain fact to another session, such as "zero rows matched", is no longer blocked and made to reword it.

## Why
That wording check exists so a person never gets an unexamined empty answer. On messages between sessions it only blocked factual reports and cost a rewrite each time, which slowed coordination work.

## What Stays the Same
Messages through the Telegram, Slack, app, WhatsApp, iMessage and email reply paths keep the check exactly as before. So does any single command that sends to a session and also to a person. Every other check on outgoing messages is unchanged.

## What to Tell Your User
Nothing needs telling. Messages to you are checked exactly as before.

## Summary of New Capabilities
Messages between your agent's sessions skip the empty-result wording check; messages to people keep it.

## Evidence
Unit test tests/unit/convergence-check-settling-agent-sends.test.ts: the wording passes in a plain local session-message send, a send with a piped body, a cross-machine send and the pinned handoff form; another check still fires in the same handoff; the wording is still caught through telegram-reply.sh, slack-reply.sh, a chained operator relay, a command that sends to both a session and a person, a chained app reply and a send on an unrelated port.
