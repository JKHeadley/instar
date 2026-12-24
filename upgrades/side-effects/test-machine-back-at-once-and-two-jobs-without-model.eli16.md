# A test machine is back at once, and two jobs run without a model

**Change class:** correction — corrects: observed: on 2026-12-23 the test line gave its main test machine no work for 16 minutes after three missed status reads, although it answered again (on 2026-12-12 it was 26 minutes); and with default settings two shipped jobs start up to 336 model sessions a day although a script exists for each — surface: Local Verify, pause of a remote test machine that did not answer, and how two scheduled jobs run

These two changes share no file and are tested together. A second computer runs our tests. If it missed three questions in a row, it got no work for half an hour, even when it was back after a minute. Now it is asked again about twice a minute, and its first answer ends the pause. A machine that fails its work, or refuses it, is still paused for half an hour, as before.

The other change concerns two jobs that look after the agent: a health check every five minutes and a feedback step every half hour. Both started a model session each time, although a finished script needs no model; a list in the settings kept most agents on the old way. They now run as scripts everywhere. Serious problems are still sent at once; smaller ones first appear quietly in the list and become a message if they last six hours.

## A lockout ends when the test machine answers

Before a change to Instar is accepted, a second computer runs all its tests. The first computer hands out the work and asks the second one again and again: are you there, are you free?

If the second computer does not answer three times in a row, the first one stops asking and gives it no work for half an hour. That is a good rule for a computer that is really gone. But often it was only away for a moment, for example because it restarted or the network dropped out. Then it sat there, healthy and with nothing to do, until the half hour was over. On 23 December somebody even restarted the whole server just to make it forget the pause.

Now the first computer keeps asking during the pause, about twice a minute. As soon as the second one answers, the pause is over and it gets work again. It is like calling a friend back: if nobody picks up, you try again a little later, instead of deciding not to call for the rest of the evening.

Two kinds of pause stay as long as before. If a result from the second computer fails its check, an answer to "are you there?" proves nothing about that, so the half hour stays. The same is true when the second computer has refused the work.

The message about a pause now says "for up to 30 minutes", because it can be shorter. To undo this change, revert it.

## The health check and the feedback drain run as scripts

Every agent looks after itself on a schedule. Every five minutes a small job asks whether its server is well and whether the disk has room. Another job, every half hour, moves feedback along.

Both were first written as tasks for a model. So each time a whole model session started, asked one question, and ended. For the health check that is 288 sessions a day, nearly always to learn that all is well.

Both jobs have had a finished script for some time. The script asks the same questions and needs no model. On one agent the health check has run that way for weeks. On all others a list in the settings kept the old way.

This change takes both names off the list, for new agents and, with the next update, for existing ones. If an owner puts a name back, the agent respects that.

One thing is different. The model wrote to you about any problem straight away. The script writes at once only when it is serious, for example when the disk is nearly full. Smaller problems first appear as a quiet item in your list. You get a message if one lasts six hours or keeps coming back.
