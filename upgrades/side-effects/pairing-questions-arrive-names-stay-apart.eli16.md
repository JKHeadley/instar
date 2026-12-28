# A pairing invitation gets its button, a failed answer names the cause, one name is not one person

**Change class:** correction — corrects: observed: the button under a real pairing invitation was held as a repeated message, a failed pairing answer did not name another computer as the cause, and two people with one name got one record — surface: the button under a pairing invitation, the answer to a tap on Approve, and the records of people

These three small changes are tested together.

Two agents can be paired with an invitation, and a button under it makes that shorter when both belong to you. The button was held back as a repeat of the message just sent. Now each pairing question is compared by its own words and buttons.

If you approve a pairing on a computer that has just lost the connection to another one, the message now says so. Until now it said only that the answer could not be sent.

If two people share a name, each now has a record of their own. If one person writes to you on two channels, you can link the two records.

To undo all three, revert the change.

## A pairing invitation always gets its button

Two agents can be paired so that they may talk to each other in private. One agent posts an invitation in a chat, and the owner passes it on to the other agent.

If both agents belong to the same person, there is a shortcut: a button "It's one of my agents" under the invitation. Whoever taps it is not asked again at the end.

On 27 December that button was missing. The server sends it as a second message right after the invitation. A check protects the owner from getting the same message twice. Because the second message was sent while the first one was still being handled, the check looked at the text of the first message. It had just been sent, so the check held the button. Nobody was told.

There was a second trap behind the first. The sentence above the button is always the same. If two invitations were posted within a quarter of an hour, the check would have held the second button as a repeat, although it belongs to another invitation.

Now a pairing question is compared by its own words and by its own buttons. Every question gets new buttons, so two invitations are never mistaken for one. The very same question twice is still shown only once, and nothing changes for ordinary messages.

A question that cannot be sent, for example because Telegram does not answer, is tried again after 5 seconds and once more after 30 seconds. If that does not help, somebody hears it. For the button under an invitation it is the session that posted it. For the questions with Approve or Finish, one plain line in the chat says what to do instead. After a failed Approve question this line answers the message in which the owner sent the invitation, so the quiet mode of the chat shows it.

Who may tap and what a tap does are unchanged. The change adds no setting and stores nothing new. To undo it, revert it.

## A pairing answer that cannot be sent says when another computer has the connection

Two agents can be paired so that they may talk to each other in private. At one point the owner taps "Approve", and the agent sends its answer to the other agent.

An agent can live on several computers. Only one of them at a time holds the connection to other agents. If the owner taps on a computer that has just lost this connection to another one, the answer cannot go out.

Until now the message in that case was: "That didn't work: your answer could not be sent to the other agent. Nothing was paired; you can try again below." That is true, but it does not say why. It sounds as if something were wrong with the other agent.

Now the message names the cause when it is proven: "That didn't work. Another computer is using the connection to that agent. Nothing was paired; you can try again below."

Proven means that the relay, the station in the middle, has said itself that another connection of this agent took over. In practice that is the agent on another computer. If the connection is only down, or nobody knows why, the old sentence stays. So the message never claims something that is only a guess. If the takeover is over and the connection is back, the old sentence stays too.

The buttons under the message are the same as before: Approve and Decline, new and working. Who may tap and what a tap does are unchanged. The message does not name the other computer, because the relay does not say which one it is.

The change adds no setting and stores nothing. To undo it, revert it.

## Two people with the same name keep their own records

The agent keeps a record for each person it knows. A record can include a name, the channels the person uses and notes about past conversations.

When a new person appeared, the agent looked for the channel and number first. If it could not find them, it tried the name. When only one record had that name, the new person could end up sharing the first person’s notes.

Now the agent looks for the channel and number. If two people share a name but have different numbers, each gets a separate record. If one person writes from two different channels, you may see two records until you link them.

Existing records stay as they are. If an old record already holds two numbers, the agent continues to recognize both. It does not guess which notes belong to which person. It will not add another number just because the name matches.

If you use the software library directly, replace findOrCreateAsync with findOrCreate and keep the same arguments.

To undo the change, revert it.
