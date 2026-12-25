# Cards come from requests, and two pages say only what is so

**Change class:** correction — corrects: observed: between 18 and 25 December 2026 every promise recorded in a conversation on one installation became a card on the Work Board, although none named a message of a person; on 25 December 2026, in a trial with simulated answers, a tick or a conversation chosen while a save was running stood under "Saved." without having been sent, and a form opened again within a second was closed with its new tick; on 25 December 2026, in a trial with made-up answers, the page said "No machine is signed up for restarts yet" while a machine had not answered, and above a card that said it could not tell — surface: the Work Board gets a new card only for a promise that answers a message or sends something outside and the form "Message footer" on the page "Messages to you" and the first line of the page "Machine care"

These three small changes share no file and are tested together.

When an agent wrote down a promise in a conversation, the server made a card for it, also when nobody had asked for that work. Now a promise gets a card only when it names the message it answers. If the number is missing, the server names the newest message and asks once; the agent confirms it or says that it is its own work. The server never guesses, because a card with a message of the owner counts as a yes. Work that sends something outside keeps its card. Existing cards stay.

In the form "Message footer" you choose what the small line under each message shows. If you changed a choice while a save was running, the form said "Saved." although the last change had not been sent. Now the choices are locked for that short moment, and open again with your values if the save fails. A form you open again right after a save also stays open.

The page "Machine care" could say "No machine is signed up for restarts yet" although a machine had not answered. Now it says "I can’t tell whether any machine is signed up for restarts", or "At least 1 machine is signed up" if one is known. When every machine has answered, the line is the one you know. The cards and buttons are unchanged.

To undo all three, revert the change.

## Only a promise that answers a message gets a card

When an agent promises something, it writes the promise down. If that happened in a conversation with a person, the server made a card for it on the Work Board. The idea was good: what a person asks for should be visible until it is done.

But the server could not tell who had wanted the work. An agent also notes many things for itself, such as "look at the numbers again on Monday". Those became cards too. In one week of December one machine made 107 such cards, and not one of them said which message it answered. The few real requests were hidden among them.

Now a promise gets a card only when it names the message it answers. If an agent forgets to name one, the server does not guess. It answers: nothing was recorded, the newest message from the person is this one, does your promise answer it? The agent then sends the promise again, either with the number of the message or with the words that this is its own work. Own work is still written down and followed up. It just makes no card.

Why does the server not simply take the newest message? Because a card with a message of the owner counts as something the owner asked for, and the agent may start at once. A wrong guess would be a yes that nobody gave.

One kind of own work still gets its card: work that sends something outside or spends money. That waits for a person's yes, and the card is where the person gives it. Cards that exist today stay as they are.

## The form "Message footer" says "Saved." only about what was sent

Under each message the agent can show a small line that says which machine, app and model wrote it. The form "Message footer" is where you choose what it shows, for every conversation or for one.

When you pressed Save, the form sent your choices and waited. But it let you go on choosing. If you ticked one more box in that moment, the answer came back, the form said "Saved." right under your new tick, and closed. The new tick had never been sent. It is like handing in a form, adding a line to your own copy while the clerk stamps the first, and being told that everything is filed.

The form also closed itself a second after a save, whatever was open by then. If you had already opened it again to change something else, it closed in front of you.

Now the choices are locked for the short time a save takes, so "Saved." always means what you see. If the save fails, everything opens again as you had set it. And the timer closes only the form it belongs to.

To undo the change, revert it.

## "Machine care" claims no more than the machines answered

The dashboard has a page about looking after the machines: which of them are signed up for a clean restart about once a week. It asks every machine and shows a card for each.

When a machine did not answer, the page said so in a small line. But the big first line read the silence as a no: "No machine is signed up for restarts yet." Sometimes it even stood right above a card that said "I can’t tell whether this machine is signed up." It is like a teacher who calls the roll, hears nothing from one pupil, and writes down that nobody has done the homework.

Now the first line keeps to what is known. If nobody is known to be signed up and an answer is missing, it says that it can’t tell. If one machine is signed up and another is silent, it says "At least 1 machine is signed up". When every machine answers, the words are the ones you know. The cards and their buttons are unchanged.

To undo the change, revert it.
