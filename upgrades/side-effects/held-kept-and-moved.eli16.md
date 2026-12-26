# Three honest answers: a held message, a request that stays, and a message after a move

**Change class:** correction — corrects: observed: when the review of an outgoing message could not finish, the answer said that the message was queued for retry, although nothing had been queued; a second conversation of the same agent withdrew an open trust request that another conversation had raised, and the owner held a code that no longer worked; on 2026-12-25 in two trial moves a message that waited while its conversation went to another machine was never answered — surface: the outbound review answer and DELETE /trust/requests/:id and what happens to an open message when a conversation changes machines

These three small changes are tested together. Two of them touch the same file, in places that have nothing to do with each other.

When the check of an outgoing message cannot finish, the message is held back, as before. Your agent used to be told that it would be sent again by itself, which was not true. Now it is told plainly that this attempt did not send it. The guide your agent reads is corrected at the next update, and a sentence you have written there yourself stays as it is.

When your agent asks you for more trust, only the conversation that asked can take the request back. Before, another conversation of the same agent could withdraw it, and the code in your hand no longer worked. Now your code stays good until you answer or the request runs out.

When a conversation went to another computer while a message in it was still open, nobody answered that message. Now it is given in once more after such a change and goes to the computer that runs the conversation. In rare cases you may get two answers instead of none.

To undo all three, revert the change.

## A held message no longer promises that it is sent again

Before an agent sends a message to a person, a second reader looks at it. Sometimes that reader cannot finish, for example because the service behind it does not answer. Then the message is held back, which is right: nobody has checked it.

The answer the agent got was wrong, though. It said that the message was queued for retry and not dropped. That is like a post office clerk who hands your letter back and says "it will go out tomorrow by itself". Nothing was queued. An agent that believed it waited, and the person never got the message. This was seen on 22 December.

Now the answer says only what is true: the review could not finish, and this attempt did not send the message. The part of the system that calls the review knows whether it tries again, so the review itself promises nothing. The guide that every agent reads at its start carried the same promise. It is corrected for new agents and, at the next update, for existing ones. A sentence that an owner has written in that place is not touched.

What is decided stays the same: without a verdict no message goes out, the time limits are as before, and messages that really are kept for later are still kept. One thing is left for its own change: the script that sends replies still advises to revise the message before trying again, although in this case the wording was not the cause.

To undo the change, revert it.

## Only the conversation that asked can take a trust request back

Your agent sometimes needs your yes, for example to be trusted with one more kind of work. It sends you a card with a code. You can answer when you like.

The same agent holds several conversations at once. Think of several clerks at one counter. One clerk hands in a form for you to sign. Until now, any other clerk could take that form back, because the counter did not write down who had handed it in. You then held a code that did nothing, and nobody was allowed to ask again for days.

Now the counter writes the name of the clerk on a slip beside the form. Only that clerk can take it back. Another one hears that the form is still waiting for you, and your code keeps working.

If the counter does not know who handed the form in, nobody takes it back. It waits for you or runs out by itself, as before.

To undo the change, revert it.

## An unanswered message follows its conversation to the new computer

Change class: correction — corrects: observed: on 2026-12-25 in two trial moves a message that waited while its conversation went to another machine was never answered — surface: what happens to an open message when a conversation changes machines

Imagine a reception desk with several rooms behind it. The receptionist takes every letter, notes it, and has it carried to the room that looks after this customer. When the answer goes out she crosses the note off. If no answer has gone out after ten minutes, she has the letter carried there again.

Now the customer is given to another room. The old room closes with the letter still on the desk. The new room gets the file, and the letter is in it, but as something old. Nobody there knows that it is still open.

The receptionist still has her note. But her rule said: another room looks after this customer, so that is their business. The new room has no note at all. So the letter stayed open for good.

This happened in two trials on 25 December 2026. The same would happen if a room burnt down in the middle of an answer and another one took over its customers.

Now the receptionist asks one more question: did this customer change rooms since I last had the letter carried? If yes, she has it carried once more, to the new room, with a stamp that says "delivered again". After that her old rule counts again, so nobody gets the same letter over and over.

If she can see that an answer has already gone out, she does nothing. If the old room cannot be asked any more, she has the letter carried anyway. Then the customer may get two answers. That is better than none.

If the customer did not change rooms, everything stays as it was.
