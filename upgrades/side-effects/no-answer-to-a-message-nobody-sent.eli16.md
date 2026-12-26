# No answer to a message nobody sent, no message lost in an outage, and nobody named by guess

**Change class:** correction — corrects: observed: reported once on 14 December 2026: after a restart without a new message, the agent sent an acknowledgment nobody had asked for; a conversation moved by an agent was written down as fixed to its machine by the operator; reported on 9 December 2026: a message sent while Slack was cut off never arrived when the server was restarted before Slack was back — surface: the first instructions of a restarted conversation and the transfer route and messages from Slack to the agent

These three small changes share no file and are tested together.

When a conversation was restarted in the background and nothing was open in it, the agent could send "Got it, looking into this" for a message nobody had written. Its instructions asked for silence and for a confirmation at the same time. Now they ask for a confirmation only when there is a message to confirm.

When one of your conversations moved to another machine, the private record could say that you had decided it, even when an agent had done it. The record now names nobody, because the ordinary way of moving cannot tell who asked. Moving works as before.

If the connection to Slack broke and the server was restarted before it was back, a message sent in between could be lost without a word. The agent now remembers when the outage began and looks back to that moment. A message it has already handled is not handled again.

To undo all three, revert the change.

## No acknowledgment without a message

A conversation with the agent is sometimes restarted in the background, for example when it moves to another account. The agent then gets a page of instructions, so that it can go on where it stopped.

If nothing is open, this page says: "Wait silently for the next message." At the end of the same page stood: "Send a short confirmation first." Both cannot be done at once, and the last words weigh the most. It is like a note on the door that says "Please do not ring" and has "Ring here" printed under it.

So it could happen that somebody got a "Got it, looking into this" out of nowhere, for a message they had never written. This was reported once on 14 December 2026.

The start already knows whether a message came with it. Now the end of the page asks the same question. Without a message it says: nothing to confirm, no greeting, no report that you are ready. Once a message arrives, confirm it as always.

If a question was still open before the restart, it gets its answer. The page says that too, and the way to send is on it.

If a message does come with the start, the page is the same as before, letter for letter.

This takes the contradiction out of the text. Whether every model then really stays silent can only be seen after the installation, and that look is owed.

To undo the change, revert it.

## A move names no unchecked author

When a conversation is moved to another machine, the system writes a small note: this conversation belongs on that machine. The note also had a line for who decided it.

That line was filled in by a guess. The system looked up which person the conversation belongs to and wrote that name down, whoever had really asked for the move. It is like a parcel office that enters the name of the flat's owner as the sender, only because the parcel left from that address. On 25 December an agent moved two conversations, and both notes said that the operator had fixed them there. The operator had done nothing.

Such a wrong name does harm later. Somebody who tidies up reads "the operator wanted this" and leaves it alone, or believes a decision that never existed.

The ordinary route cannot know whether a person or an agent asked. So it now writes no author at all. Everything else stays: the move happens, the conversation may still be fixed to its new machine, and notes that exist already are not changed. Older notes may therefore still carry a name that was guessed; this change does not judge them. Knowing for certain who asked needs the verified phone to be carried along, and that is a change of its own.

To undo the change, revert it.

## A message from a Slack outage is found

People can write to the agent in Slack. If the connection to Slack breaks, the agent looks for what it missed as soon as it is back.

For that it must know from when on it was deaf. After a restart it took the time of its last note. It writes such a note every minute: "These conversations are open." The mistake was that it also wrote them while Slack was away. It is like somebody who sleeps through a visit but has a clock that ticks on. In the morning they ask only who came after the last tick.

So a message that was sent during the outage was lost if the server was restarted before Slack was back. This was reported on 9 December 2026.

Now the agent writes down when it became deaf, beside the note. The next look goes back to that moment. Only when Slack has answered is the moment crossed out. If Slack refuses, it stays for the next try.

Nobody should get an answer twice. For the longer look back, the agent compares with its own log. A message that stands there was already handled and is left out.

Two limits remain. Only the latest message of each channel is handed over, as before. And commands do not stand in the log: if a look back failed, a command was given after it, and the server was restarted before the next good look, that command could be carried out a second time.

All of this was tried with a made-up Slack.

To undo the change, revert it.
