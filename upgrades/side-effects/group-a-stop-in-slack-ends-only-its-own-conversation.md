- **Harm:** a stop written in one Slack conversation ended every running session of the agent, also those of Telegram and the app. It was recorded nowhere, so the minute check could start the stopped conversation again, and the run files stayed active. In Telegram and in the app a stop ends only its own conversation since the change of the revival queue. Read in the code on 26 December 2026, not seen in use.
- **Smallest change:** one function ends the one Slack conversation a stop was written in, and both ways in use it: a Slack message, and a Slack message sent from the phone app. It records the stop under the number of that conversation, marks its run as stopped, drops the messages that wait for it, holds the setup its session was running, and ends its session. The answer comes from the table Telegram already uses. The two functions that acted on everything had no other caller and are removed.
- **Left out on purpose:** what counts as a stop and who may give one; the pause; stops in Telegram and in the app; the refusal of Slack messages from people who are not allowed; every switch.

# Side-Effects Review — Group: a stop in Slack ends only the conversation it was written in

**Version / slug:** `group-a-stop-in-slack-ends-only-its-own-conversation`

**Change class:** correction — corrects: observed: on 26 December 2026, in the code, a stop written in one Slack conversation ended every running session of the agent, also those of Telegram and the app, and was recorded nowhere — surface: a Slack message, and a Slack message sent from the phone app

## Summary of the change

stopSlackConversation takes the key of one Slack conversation. It records the stop, marks the run file as stopped, drops the waiting and the held messages, holds the setup of that session and then ends the session. The Slack handler and the bridge for the phone app call it; the bridge asks for the key the way a delivery does, so a thread without its own session leads to the session of its channel.

## Composition

The single member is upgrades/side-effects/a-stop-in-slack-ends-only-its-own-conversation.md, with its plain record upgrades/side-effects/a-stop-in-slack-ends-only-its-own-conversation.eli16.md and its release fragment upgrades/next/a-stop-in-slack-ends-only-its-own-conversation.md.

## Decision-point inventory

One. A stop ends a session and drops messages. It reaches less than before: one conversation in place of all of them. Who may give a stop, and what counts as one, is decided where it was.

## 1. Over-block

A stop drops the waiting messages of that conversation only, and the people who wrote them are told.

## 2. Under-block

A start that is already in progress is not called back: a stop within seconds of a message can be followed by the start for that message. This is older than the change. The minute check compares the time Slack gave the stop message with the clock of this machine; if that clock is behind by more than the travel time of the message, the stop looks older than its own message and the conversation can come back. In a thread without a session of its own, a pause sent from the phone app still finds no session; the stop finds the session of the channel. The pause is not changed here. A session on another machine is not reached.

## 3. Level-of-abstraction fit

Simplest sound route: one function for one conversation that both ways in call, so they cannot differ again.

## Framework generality

The same for every engine: the server ends the session of one conversation, whatever runs in it.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The minute check and the watch for runs without a session ask the same saved record and find the stop there. The change that keeps a stop in Telegram over a restart is the base of this one; for Slack only the minute check asks the saved record after a restart.

## 6. External surfaces

The answer to a stop in Slack: the three texts Telegram already uses, in the thread where the stop was written. The phone app shows whether something was stopped, as before.

## 7. Multi-machine posture

A Slack stop acts on the machine that received the message, as before. A session of that conversation on another machine is not ended by it, and the answer then says that nothing was running here to stop; that is as before and named under the limits.

## 8. Rollback cost

Revert the commit. No file changes its form, so nothing has to be converted.

## Conclusion

A stop in Slack ends the conversation it was written in and no other, is recorded, and is answered truthfully. No live case is counted: the fault was read in the code. After the installation the first real Slack stop is read once in the saved record: one entry for that conversation, and the sessions of the other conversations go on.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer. The record of a stop ends by its existing age limit, and a new message of the person starts the conversation.

## Evidence pointers

tests/e2e/slack-stop-one-conversation.test.ts. No live case is counted: the fault was read in the code. After the installation the first real Slack stop is read once in the saved record: one entry for that conversation, and the sessions of the other conversations go on.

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

## Second-pass review

**Reviewer:** echo-ladder-operations for the code, echo-jev for the meaning; none of them the author
**Verdict:** PASS on the code

- Read on 26 December 2026. The PASS on the meaning stands on head 2608fd04, the PASS on the code on f08954b4; between the two only the new test file changed: one more case for a stop in the app, and a restart inside the case of the minute check. No line under src differs.
- Before that, the author's own reader found that a stop sent from the phone in a thread without its own session would have missed the session of its channel, and that messages waiting in the inbound queue were not dropped. Both are repaired, each with its own case.
- The readers asked that four limits are named: no word in a Slack chat ends all sessions any more, a start already in progress is not called back, the pause from the phone in such a thread finds no session, and the minute check compares the clock of Slack with the clock of the machine. All stand in this record.
