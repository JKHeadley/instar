# Messages are judged where they are sent, not in the command: side effects

**Change class:** correction — corrects: observed: in the second half of December 2026 a check that ran before every command refused commands that only wrote a file, because the text held the name of a send program — surface: the commands of an agent and the check of its messages on the server

Tier 1. Runtime file: src/core/unseenLinks.ts, src/core/MessagingToneGate.ts, src/server/routes.ts, src/core/PostUpdateMigrator.ts, src/core/instarSettingsHooks.ts, src/core/installCodexHooks.ts, src/core/PreToolLook.ts, src/commands/init.ts, src/scaffold/templates.ts. Test file: tests/unit/unseenLinks.test.ts, tests/integration/telegram-reply-answered-before.test.ts, tests/e2e/answered-before-alive.test.ts, tests/unit/PostUpdateMigrator-pretooluse-parity.test.ts, tests/unit/PostUpdateMigrator-antiConfabulation.test.ts, tests/unit/instar-settings-hooks.test.ts, tests/unit/history-scope-advisory.test.ts, tests/integration/fresh-install.test.ts.

- **Harm removed.** An agent writes a file, for example a note or a test, and the command is refused before it runs. The reason: the text in the file holds the name of a program that can send messages, and a word list judged the whole command as if it were a message. The agent had to write the same work again in another way. Nine of ten refusals in two weeks stood in the way of something that sent nothing to a person.
- **Smallest change.** The word list and the check that started it are taken out. The server already reads every finished message to a person and judges it by meaning. It takes over the two points it did not have. First, a claim of something seen or felt that this conversation does not show, and praise or giving in that nothing in the conversation carries. Second, a web address that the session was never given. The second one needs no model: the server looks into the record of the session.
- **Left out on purpose.** The guard for dangerous commands, the external operation gate and every other check before a command stay as they are. No other rule for messages changes. The two new points are hints: the message comes back once with the reason, and the agent decides. Both can be answered in two ways: change the message and send it again, or send it unchanged with one line that says why it is right. Neither can stop a message for good. A session whose record cannot be found or read gets no hint about addresses, and its message goes out as before. An address is only compared, never opened.
- Tone-check trial: 18 invented messages, each read once by two models with the exact wording of this change. Before it no rule asked for this, and of five invented bad messages none came back. With it all eight good ones pass, and eight of ten bad ones come back with each model; the two that pass claim a memory that the conversation neither shows nor denies, which the rule leaves alone on purpose. Evidence: the eighteen cases and both result files of 29 December 2026 are kept with the papers of this change.
- **Over-block and under-block.** The checks before a command and the check of a finished message to a person.
- **Failure.** If the record of a session cannot be read, no hint about addresses is given and the message goes on to the other checks. If the update cannot read the registration of Codex, it writes the file that does nothing, because a missing file could disturb every command. If a file cannot be deleted, the update names it as an error and goes on. A Codex session that is running during the update still calls the deleted file until it is started again: tried with Codex 0.180.0, it prints two lines about a failed hook before each command, and every command goes through.
- **Does the server wait?** Reading the record of a session, only when the message holds an address that is neither a familiar service nor the agent's own. A record above 64 MB is read only in its newest part, so an old address can get the hint.
- **Layer and authority.** None is added. Both new points are hints that the agent can answer. The walls for a live credential and for ending one's own work stay in front of them. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The hint about addresses is given on the machine where the session runs, because its record lies there; also when the message is then passed on by another machine. An older machine sends as before.
- **External surfaces.** Two new reasons in the hand-back of a message to the agent. No page, no setting and no text for a person is new.
- **Rollback.** Reverting brings the check and its files back with the next update. Nothing has to be cleaned up.
- LIVE: on with the installation

## Seen before

- **Searched:** the earlier designs for this check. Guessing from the command text what will be sent failed in three attempts in July, and the right place named there was the place of the sending.
- **Searched, leftovers:** the builder looked for the names of the three removed files in the whole tree. Left are the update step and the settings step that take them out, the list of old file names that the update knows, cases that show the check is gone, and two stored copies in the folder .instar of this repository that nothing starts. Documents and release notes keep the names as history.
- **The reader's search:** The non-author reader's own search for leftover mentions was stopped by the old check and was not made; the reading rests on the builder's search.
- **Reused:** the hand-back of a message with its reason, and the server's own way to find the record of a session.
- **Not used:** one more exception in the word list. It had been repaired at least eight times in December.

## Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named six points; all are answered here.

- **Channel parity.** The hint about addresses needs the record of the session. A message to WhatsApp or iMessage names no session, so the hint cannot be given there; every rule of the check by meaning, with the new one about claims, holds for these messages too. The removed check never looked at the finished message on any channel.
- **Framework-agnostic.** Both kinds of session record are read. When an engine keeps no results of its web search, the record cannot say whether an address came from there. Then no hint is the honest answer; a hint would call right addresses wrong.
- **Judgment within floors.** Right: an invented page under a familiar service gets no hint. The list of familiar services is the one the removed check had, with a few names more. Many of these addresses are written from general knowledge and are right, and no look into the record can tell the two apart. It is a limit, not a safeguard, and stays named as one.
- **Observability.** Every hand-back of a message is counted by its rule in the server's log already, together with the answer of the agent. No text of a message is kept. So right and wrong hints can be counted at any time, not only once.
- **No deferrals.** The look after the installation needs real messages, which do not exist before it. It is a written task of the builder, with a second session as the reader. The part that can be shown before, a written file that is not refused, holds because the refusing program is gone.
- **Simplest robust route.** The simplest route is the one taken: the classifier is not made cleverer, it is removed. The script and its link helper were started by nothing else, so keeping them would leave dead files that look like a protection.

## Framework generality

It holds for Claude Code and Codex alike. For both the server judges the finished message, and it reads both kinds of session record. Where the record of an engine does not keep the results of its web search, no hint about addresses is given.
