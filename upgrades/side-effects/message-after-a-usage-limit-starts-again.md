# A message after a usage limit starts the conversation again: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 a test on the unchanged code showed that a message to a conversation whose session had ended at its usage limit started nothing, although another connected account had room, and answered with an internal detail and three account commands — surface: the Telegram answer to a message whose session has ended

Tier 1. Runtime file: src/commands/server.ts, src/core/SessionManager.ts, src/core/UsageWallRescue.ts, src/core/routineCodexPlacement.ts, src/core/windowAwarePlacement.ts, src/messaging/userNotices.ts, docs/specs/usage-wall-rescue.md, docs/specs/usage-wall-rescue.eli16.md. Test file: tests/unit/quota-death-restart.test.ts, tests/unit/usage-wall-rescue.test.ts, tests/unit/codex-spawn-wall-placement.test.ts, tests/unit/interactive-session-pin.test.ts, tests/unit/always-available-token.test.ts, tests/integration/resume-follows-account-spawn.test.ts, tests/integration/codex-spawn-wall-placement.test.ts, tests/unit/resume-follows-account-dead-pane.test.ts.

- **Harm removed.** When a session had ended at the usage limit of its account, the next message to that conversation started nothing. The person got a red notice with an internal detail of the check and was told to switch the account by command, add an account, or write again. Another connected account with room was not tried. Shown on the unchanged code by a test on 26 December 2026.
- **Smallest change.** The message starts the conversation again, like a message to any other ended session, when the start goes to another connected account than the one that just ended. When every account reads full, nothing starts and the answer says so. When nothing is known, the person is told once that the limit may still hold, and the next message starts the conversation.
- **Left out on purpose.** Every other start, the order in which accounts are chosen, account pins and exclusions, the Always available sign-in, sessions that a person stopped on purpose, and the notices about sessions that are still alive.
- **Over-block and under-block.** Over-block: when every account reads full, by a reading that can still be true, and once for each ended session when nothing is known about the accounts. Under-block: a start on an account that is in truth full ends at the limit again, and only another message tries again.
- **Failure.** If the accounts cannot be read, the person is told once that the limit may still hold, and the next message starts the conversation. When the server gives an unanswered message in again by itself, that starts nothing once the person was told, and says nothing twice. Which conversations were told is kept while the server runs; after a restart of the server the line may come once more. If the answer cannot be sent, that is written to the log.
- **Does the server wait?** No. The readings are already in memory; no account is asked anew before the start.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The message is handled on the machine that serves the conversation, with the accounts this machine can use. Nothing new is stored or shared between machines.
- **External surfaces.** The answer in Telegram when a message reaches a conversation whose session ended at its usage limit. The old notice is gone, the usual line about a restarting session takes its place, and there are two new texts: one when every account is full, one when nothing is known. No route, setting or stored format changes.
- **Rollback.** Revert the commit. Nothing is stored in a new form.

## Seen before

- **Searched:** the path from an arriving message to a new session, both choosers of an account, every test that names them, the store for messages waiting for a session, open pull requests and the history of the files.
- **Found:** the ordinary restart stood right beside this case and was only blocked for it. A fresh start already picks an account with room by itself. It could still pick the ended one again, because its last stored reading may be older than its end.
- **Not a repeat:** moving a session that is still alive at its limit exists already and stays as it is. This change is about a session that has already ended.
- **Honest limit:** in the message history of the agent this was built with, the old notice does not occur since May 2026. The fault is read from the code and shown by the test, not counted in use. Other agents were not checked.

## Constitution check

One completed run, 113 standards, four possible points, all answered. One repair came after it: where nothing is known about the accounts, the person is told once that the limit may still hold, and the next message starts the conversation. It adds no new decision by a model and no loop.

- **Can a wrong reading hold a message back?** Only if every connected account reads full at the same time, by a reading that is fresh or whose reset still lies ahead. Another connected account without a full reading is enough for a start. Where nothing is known, one message is answered by a plain line and the next one starts the conversation. Before this change every such message was held back, also when another account was free. The sender is told at once and never left in silence.
- **Why no automatic second attempt?** A start that ends at the limit again shows it only some time later, when the session is already running. A second start by itself would then be a new loop that starts sessions, and it could answer the same message twice. The next message tries again, and by then the readings are newer.
- **Why does the person have to send the message again?** Because nothing in this path keeps a message for hours or days, and the text must not promise what the code does not do. Before, the person had to understand accounts or write twice in every case; now only when no account has room. Keeping such a message until an account is free again is a larger piece with its own risk of a double answer, and it is no part of this change.
- **Is there proof through the real channel?** Not yet for a real used-up account, and no account is used up for a test. The cases run the shipped message handler from the arriving message to the start, with invented sessions. The type check covers one line of wiring in the server start. A look at a real case belongs after the installation.

## Framework generality

Claude Code and Codex conversations both start again on another account of their own kind; there is a case for each, and for the history that goes along. A conversation on another framework takes the ordinary restart, because no accounts are listed for it.
