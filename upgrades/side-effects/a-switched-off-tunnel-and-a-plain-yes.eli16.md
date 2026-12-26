# A tunnel switched off on purpose is no failure, a plain yes to a settings question is explained, and a card is answered with Yes

**Change class:** correction — corrects: observed: seen on 25 December 2026 in the code of the day: with the tunnel switched off in the settings, every run of the job that renews the dashboard link counts as a failure; reported on 13 December 2026: a person answered a settings question with a plain yes, nothing changed, and nobody said why; on 25 December 2026 three project cards asked the owner a yes-or-no question, and the only button for yes said Done and then asked what was done — surface: the job list and the job that renews the dashboard link and settings questions in a Telegram conversation and the project cards on the Work Board

These three small changes share no file and are tested together.

A job renews the link to the dashboard in Telegram. If the tunnel is switched off in the settings, there is no link to renew, but the job still counted a failure on every run. Now it says "skipped". If the tunnel is switched on and missing, that is still reported.

The agent asks before it changes an important setting, and only a reply to that question counts. If you typed a plain "yes" instead, nothing happened and nobody told you why. Now the agent is asked to say that nothing has changed and how to confirm. A plain "yes" still approves nothing.

When only the owner's own judgment is left in a project, a card asks for it in one plain question. Beside "Not yet" stood "Done", which is no answer to that question, and a tap on it asked "What was done". Now the button says "Yes", and the next step shows the question, the answer and what happens.

To undo all three, revert the change.

## A tunnel switched off in the settings is no failure

A small job runs every quarter of an hour. It makes sure that the link to the dashboard in Telegram still works.

This link needs a tunnel, a way from the internet to the agent. Some owners switch it off, because they use the dashboard only at home. Then there is no link to renew.

The job did not know this. It came back every time and reported: "Failed, no tunnel." It is like a letter carrier who reports a lost letterbox every day, although the house has asked for no mail.

Now the job is told: switched off on purpose, nothing to do. This is no failure.

If the tunnel should be there and is not, the job still reports a failure. That is what it is for.

It was tried with a made-up Telegram and a made-up tunnel.

To undo the change, revert it.

## A plain yes to a settings question is explained

Before the agent changes an important setting, it asks. To agree, you reply to that very message with "yes". This is on purpose: the reply shows which question you mean.

But many people simply type "yes". Then nothing happened at all, and nobody said why. It is like calling "yes" across a full room when a form needs a signature: the clerk hears it, but puts nothing in the file and says nothing.

Now the clerk speaks. If exactly one question is open, the agent is told: this person said yes, but not on the form. It puts the question on the table again and says in one sentence how to confirm.

The yes itself still changes nothing. It may have been meant for something else. The note tells the agent so: if the yes answers something else in the conversation, the agent leaves the question alone.

With two open questions the agent gets no note, because nobody could know which one was meant.

It was tried with made-up conversations only.

To undo the change, revert it.

## A yes-or-no question on a card is answered with Yes

When only the owner's own judgment is left in a project, a card asks for it. The card asks a plain question, for example "Do you find the weekly plan useful?".

The buttons did not follow. Beside "Not yet" stood "Done", which is no answer to such a question. After a tap on "Done" the page asked "What was done" and refused an empty line, although the owner had done nothing except answer.

Now the button says "Yes" on these cards. The next step shows the question, the answer "Yes" and what happens: the question leaves the list and can be reopened later. Then the PIN is asked, as before. The answer is stored exactly where "Done" was stored, with the note "Yes".

Every other card keeps "Done" and its note. That includes a card that asks about more than one open item, because one "Yes" would then answer something the owner cannot see.
