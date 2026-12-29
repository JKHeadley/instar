# A message waits while a menu is open in its session, and a person can still answer it: side effects

**Change class:** correction — corrects: observed: a message for a session was typed into an open menu, so its words were lost and its Enter chose a row, found on 28 December while the log of the helper for stuck messages was read — surface: running sessions and the messages sent to them.

Tier 1. Runtime file: src/core/MenuHeldMessages.ts (new), src/core/SessionManager.ts, src/core/openMenu.ts, src/messaging/messageDeliveryTmuxOps.ts, src/monitoring/sentinelWiring.ts, src/server/WebSocketManager.ts, src/server/AgentServer.ts, src/server/routes.ts, src/commands/server.ts. Test file: tests/unit/messages-wait-for-menus.test.ts (new), and cases in StuckInputSentinel-open-menu, sentinelWiring, WebSocketManager, ActiveWorkSilenceSentinel-resting, message-delivery-codex-submit, telegram-message-injection and the end-to-end test of the terminal on the phone.

- **Harm removed.** When a session shows a menu, a message typed into it is lost, and the Enter behind it chooses a row that nobody chose.
- **Smallest change.** Right before a message is typed, the pane is looked at. If a menu is open, the message waits in a list and goes in when the menu is gone. What a person types passes, because it may be the answer. Two nudges for silent sessions press no Enter on a menu.
- **Left out on purpose.** The first look at running sessions, one day after the installation. CMT-11934 stays open until then.
- **Over-block and under-block.** A message can wait for a long time, as long as the menu is open. Before, it was lost at once. An answer from the chat no longer closes a choice screen by accident: it waits until somebody answers the screen in the dashboard or the app, and the notice about the open screen says so. If the session ends while a message waits, the message is reported and not typed into the next session of the same name.
- **Failure.** If the list cannot be written, the message is refused and stays with its sender. If tmux gives no answer, or the pane refuses the text before anything was typed, the message stays and is tried again. If the screen cannot be read, a message is typed as before, and a nudge presses nothing. If the server stops in the moment after typing, one message can arrive twice.
- **Does the server wait?** New: a message waits while a menu is open. There is no limit, because a menu may wait for a person. The look comes every two seconds and only while something waits.
- **Layer and authority.** No new authority. Automatic writers may no longer type into an open menu; a person still may. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps the list for its own sessions, because the screen it waits for is on that machine. Nothing is shared.
- **External surfaces.** Running sessions, and messages to them from the chat, from other sessions and from helpers.
- **Rollback.** Revert the commit. Messages that wait at that moment stand in state/menu-held-messages.json and are not typed any more; the list is usually empty.
- LIVE: on with the installation; no setting is needed.

## Seen before

- **Searched:** every place that types text or presses Enter in a running session.
- **Found:** all text goes through one method, except letters of other sessions to Claude Code, which have a writer of their own. Both ask the same question now.
- **Differs:** the first message of a new session has its own check for this and keeps it. The delivery rows of Codex stay in their own table and are not typed while a menu is open.
- **Same line of work:** the function that recognises an open menu came with the change before this one.

## Constitution check

The check was completed on this record on 28 December 2026, against 113 standards. The run named nine points.

- **The screen alone decides that a message waits.** Kept. Holding a message is not a refusal: it stays whole and goes in later. The other side was seen to lose the message and to choose an answer. The note after three minutes shows a wrong hold.
- **A flag says that a text comes from a person.** Right to ask. The flag is set in the code only where a person is known already: the terminal of the dashboard and of the phone, the answer to a prompt, and the input route, all behind the login of the agent. No message can carry it, and it opens nothing except the way past this one look.
- **One message every two seconds is slow.** Kept. Only messages that met a menu go this way, and there are few. The pause gives the program time to take one text before the next look.
- **The look goes on without an end.** It runs only while a message waits, and ends when the menu is gone or the session has ended. It reads one screen. Without it a message would have to be thrown away.
- **Held messages can wait long, or stay behind after a revert.** Both stand in the paper. A message whose session has ended is reported and not dropped in silence. After a revert the file stays and can be read.
- **The list lies on one machine.** Right for this list: it belongs to a pane, and a pane exists on one machine. When a conversation moves, its session here ends, and what waited is reported.
- **Menus of Gemini with other marks are not covered.** Said in the paper. Nothing was tried there, and an unknown screen is handled as before.
- **One note cannot show whether the change helps.** Accepted. The list itself shows what waits, the note names the session, and the log of the helper for stuck messages shows if text still lands in a menu.
- **The proof stands on tests.** They run the real writer and a real terminal server for the phone. The first look at running sessions follows on the day after the installation; CMT-11934 stays open until then.

**Simplest route.** One look in the one method all writers pass, and one small list. Letting the sender try again would need a change in every sender, and most of them do not wait for an answer.

## Framework generality

The look works for claude-code and codex-cli. For gemini-cli nothing was tried; a menu that marks its row in the same way is recognised, and every other screen is handled as before.
