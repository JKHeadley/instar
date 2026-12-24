# A failed search copy no longer drops the Slack message: side effects

**Change class:** correction — corrects: observed: in tests on main of 2026-12-23 a failed write of the search copy drops the Slack message in front of it — surface: a Slack message still gets its answer when that write fails

Tier 1. Runtime files: src/messaging/slack/SlackAdapter.ts and src/server/routes.ts. Test files: tests/unit/slack-message-logged-dispatch-contained.test.ts, tests/integration/slack-reply-adapter-timeout.test.ts and tests/e2e/mobile-slack-from-app-alive.test.ts.

- **Harm removed.** A Slack message or a shared file was dropped when its search copy could not be written, and a delivered reply was answered with a 500. Shown by tests on today's main; not counted on a live server.
- **Smallest change.** One small method in the adapter for its three places, and one catch in the reply route.
- **Which setting removes it.** None.
- **Left out on purpose.** The same guard for iMessage, where nothing listens today, and a second try for the search copy.
- **Over-block.** Nothing is refused.
- **Under-block.** The listener does more than the copy, for example it ends the "still working" notice. If the copy fails, the rest of the listener is skipped for that one message, as before. The message itself goes on.
- **What the operator sees.** A degradation report named TopicMemory.dualWrite, the name Telegram already uses. The place that was already protected printed its failure and now reports it too. The reply route only prints it.
- **Layer and authority.** The adapter owns the message, so it protects it. No new authority. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by nature: the failed write happens inside the server that received the message, in the same call, so only that server can catch it. Every machine runs the same code.
- **External surfaces.** The Slack reply route answers 200 instead of 500 when Slack has the reply and only the copy failed. A failed send is still a 500, and a timeout is still a 408.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** every place in the source that calls this listener, the history of the Slack adapter, and open and merged pull requests about it.
- **Found:** pull request #3263 by JKHeadley with this repair, never landed. Telegram's two places and the shared message logger already catch the same failure, and so does one of Slack's three.
- **Differs:** nothing in kind. This carries that repair onto today's main with fewer tests and without the iMessage part.

## Constitution check

One run on this record, completed, two possible violations.

- **Live-User-Channel Proof Before Done.** True: nothing here was shown in a live Slack channel, and the release note says so. The fault needs a database that refuses to write, and making a live agent's database do that would risk real messages. The tests drive the adapter's own code for incoming messages with a faked network, and the real reply route, once also on a server built as in production, with a stand-in for the adapter.
- **An Instar Agent Is Always a Multi-Machine Entity.** The first draft named no reason, so here it is: the failed write happens inside the server that received the message, in the same call, and no other machine can catch it. Each machine that receives Slack messages runs the same code, and nothing is stored or sent between machines.

## Framework generality

The change is framework-agnostic: it sits in the Slack adapter and in the route for Slack replies, before and after any session, and has no branch on claude-code, codex-cli or gemini-cli.
