# A stop in Slack ends only the conversation it was written in: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, in the code, a stop written in one Slack conversation ended every running session of the agent, also those of Telegram and the app, and was recorded nowhere — surface: a Slack message, and a Slack message sent from the phone app

Tier 1. Runtime file: src/core/slackConversationStop.ts, src/core/SlackRefusedHold.ts, src/commands/server.ts, src/server/AgentServer.ts, src/server/mobileSlackRoutes.ts, src/recommended/setupState.ts. Test file: tests/e2e/slack-stop-one-conversation.test.ts.

- **Harm removed.** A stop written in one Slack conversation ended every running session of the agent, also those of Telegram and the app. It was recorded nowhere, so the minute check could start the stopped conversation again, and the run files stayed active. In Telegram and in the app a stop ends only its own conversation since the change of the revival queue. Read in the code on 26 December 2026, not seen in use.
- **Smallest change.** One function ends the one Slack conversation a stop was written in, and both ways in use it: a Slack message, and a Slack message sent from the phone app. It records the stop under the number of that conversation, marks its run as stopped, drops the messages that wait for it, holds the setup its session was running, and ends its session. The answer comes from the table Telegram already uses. The two functions that acted on everything had no other caller and are removed.
- **Left out on purpose.** What counts as a stop and who may give one; the pause; stops in Telegram and in the app; the refusal of Slack messages from people who are not allowed; every switch.
- **Over-block and under-block.** Over-block: in a channel whose threads have no session of their own, a stop in one thread ends the session of the whole channel, because that session does the work of the thread. Under-block: until now a stop in Slack ended every session; from now on no word in a Slack chat ends all of them, as in Telegram. A person who meant every conversation has to write the stop in each of them; the answer says that other conversations keep running.
- **Failure.** Each step before the end of the session may fail without keeping the session from being ended; the failure is written to the log. If the session itself cannot be ended, the answer says that it is still running.
- **Does the server wait?** No new wait. The stop does a few small writes for one conversation before it ends the session; none of them can hold it up.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A Slack stop acts on the machine that received the message, as before. A session of that conversation on another machine is not ended by it, and the answer then says that nothing was running here to stop; that is as before and named under the limits.
- **External surfaces.** The answer to a stop in Slack: the three texts Telegram already uses, in the thread where the stop was written. The phone app shows whether something was stopped, as before.
- **Rollback.** Revert the commit. No file changes its form, so nothing has to be converted.

## Seen before

- **Searched:** every place that ends sessions on a stop, the table of answers, the held and the waiting messages, the setups, the run files, the minute check, the guide texts for agents, open pull requests and waiting changes.
- **Found:** the stop in Telegram and in the app ends one conversation and has a table of three true answers. The guide for agents already says that a stop ends only its own conversation; Slack did not do what it says.
- **Set aside:** a second table of answers for Slack, and a new word that stops everything. No such word exists in Telegram or the app either.
- **Differs:** docs/specs/reaper-open-work-revival-cmt2813.md lists "A Slack stop is unchanged" as a check for its own rollout, and docs/specs/team-roles-and-access.md gives the wide reach of a Slack stop as one reason why team phones do not reach Slack. Both texts describe their own state and stay; the rule for team phones is not changed here.

## Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named five points; all are answered here.

- **Ownership-Gated Side Effects.** True and not new: a Slack stop acts on the machine that received the message, before this change as well. What changes is only how far it reaches there. The answer does not claim more than it knows: it says that nothing was running to stop. Sending a stop on to the machine that owns the conversation is a piece of its own and is named here as open.
- **Structure Decides Alone Only on an Exact Match.** Both limits are older than this change and are named. Until today no Slack stop was recorded at all, so the minute check could start the conversation every time; now it can do so only if the clock of the machine is behind by more than the travel time of the message. A start already in progress was not called back before either.
- **A Directive Holds Until Superseded or Done.** The age limit comes from the change that built the saved record, and is not touched. A Slack stop was not kept at all before, so it now holds longer, never shorter.
- **Judgment Within Floors.** No new ceiling: in Telegram and in the app a stop ends one conversation already, and the guide for agents says so. In Slack the wide reach was applied to every stop, also to one meant for a single chat, and ended work nobody had named. The answer says openly that other conversations keep running, so a person who means all of them knows it at once. A word for all of them would be a new ability in every channel and does not belong in this repair.
- **Live-User-Channel Proof Before Done.** The conclusion is about the code and its tests. The record says that no live case is counted, and that the first real Slack stop is read after the installation. A trial in a real Slack would end real work or write to real people, so it is not done beforehand.

## Framework generality

The same for every engine: the server ends the session of one conversation, whatever runs in it.
