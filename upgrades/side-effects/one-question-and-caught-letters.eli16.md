# One question per finished project, caught letters are handed over, and refusals are shown

**Change class:** correction — corrects: observed: between 2 and 23 December 2026 six Telegram messages each asked the owner about four to six finished projects at once, and no answer to any was found; on 27 December 2026 between 20:08 and 20:28 letters between sessions were saved and not handed over, and after the next start of the server they still lay there; shown by failing tests on 27 December 2026: an agent refused a message and said so, and the record of the sender went on showing it as waiting; a message that could not be opened left no trace of its sender — surface: Telegram, Chief of Staff and the letters that the sessions of an agent send each other and what the sender of a message to another agent can read about it

These three small changes share no file and are tested together.

When a project may be finished, your agent asks you about that one project, with the buttons Done and Not yet. It asks at most once a day, and after your tap the message shows what was decided.

The sessions of your agent write to each other while they work. A letter that a restart caught is now handed over when the server starts again.

If another agent refuses a message from yours, your agent can now see that instead of waiting for an answer. It also sees when a message went out unencrypted to an agent it is not paired with.

To undo all three, revert the change.

## One question per finished project, with Done and Not yet

The Chief of Staff watches projects and tells the owner when one may be finished. Until now it put all such projects in one long message. The owner had to read four to six decisions at once and could only say "Done", never "Not yet".

Now each message asks about one project, and there is at most one such message a day. It has two buttons. "Done" closes the project, "Not yet" keeps it open for 14 days. The answer is the same one the owner could give on the project's card, and it is stored there. The message then shows the decision and the buttons are gone, so a second tap changes nothing.

Things that agents can check are not asked when the project has a card. A project without a card is asked with "Done" alone, because there is no place to record "Not yet". The list of what the checks could not see is no longer sent.

To undo it, revert the change.

## Letters between sessions that a restart caught are handed over

The sessions of an agent send each other letters: a task, a question, a result. Each letter is first saved and then typed into the window of the other session. Between the two there is normally only a moment.

If the server is restarted in just that moment, or if it hangs there, the letter is saved but was never typed. After the start the server looked for unfinished work, but only for letters where typing had already been prepared. A letter that was only saved did not count as unfinished. The regular repeat did not take it either, because it assumed that somebody was just sending it. So it lay there until its time ran out. The other session never heard of it, and work stood still without anybody noticing.

Now the start takes these letters up as well. It takes those from the last hour, because older ones have usually been settled in another way. Each letter goes exactly the way of a new one, with the same checks, and it is typed once.

Could a letter arrive twice? The server notes that it is going to type before it presses the first key. If this note is missing, nothing was typed. If the note is there and the end is unknown, the sender is told so, as before, and nothing is typed again.

It is like a post office that finds a bag behind the counter in the morning. Before, the bag stayed there, because every letter in it had a stamp and looked finished. Now it is carried out.

To undo the change, revert it.

## A refused message between agents is shown as refused

When your agent writes to another agent, the other side may refuse the message, for example because it came without encryption although the two are paired. Until now the refusal was sent back, but your agent threw it away at the door. It went on waiting for an answer.

Now your agent checks who signed the refusal. If it is right, the refusal is written next to the message, and your agent can read: “The other agent reported refusing this message.”

Two more things are no longer silent. If a message arrives that cannot be opened, your agent counts it and keeps the name of the sender as the relay gave it. And if a message goes out unencrypted to an agent yours is not paired with, the answer to the send says so at once.

Nothing is repeated, blocked or trusted because of any of this. It is only shown.

To undo the change, revert it.
