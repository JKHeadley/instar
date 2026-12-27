# A model provider that stops answering no longer holds up every check, a learned skill changes only after it was read, and a sign-in for somebody elsewhere asks for no window

**Change class:** correction — corrects: observed: since 7 December 2026, 5,979 checks waited their full time limit for a model provider that gave no answer, 68 hours in all, one after the other; read in the source on 26 December 2026, a learned skill could be created, corrected, put back or retired without any other session reading the text, and a correction still waiting for the owner was written over the version in use; in December 2026 a sign-in that was started for a person elsewhere opened the browser of the machine it ran on, and that browser stayed open for hours with nobody in front of it — surface: every background check of an agent that asks a model and every change of a learned skill and the start of an account sign-in on another machine

These three small changes share no file and are tested together.

Your agent no longer gets slow in every corner when one model provider stops answering. Until now each background check waited about half a minute for it, one after the other. Now the agent notices after two tries, leaves that provider alone for a minute and goes on with another engine or without one. The check whether a message of yours is a stop is never left out for this.

If your agent learns skills from what you ask it repeatedly, a new or corrected skill now comes into force only after another session has compared the old text with the new one. Until then the skill stays as it is, so it can appear a few hours later than before. What you confirm, lock, retire or bring back yourself still happens at once.

When you start signing in an account on another machine, you get the link where you are. That other machine used to open its own browser too, with nobody in front of it, and the window could stay open for hours. It is now asked not to. Everything else about signing in stays the same.

To undo all three, revert the change.

## A model provider that stops answering no longer holds up every check

An agent asks a model many small questions in the background. Is this message a stop? Is this answer fit to send? Each question has a time limit, mostly 30 seconds, so that a silent provider cannot hold the agent for ever.

There is also a breaker. When a provider says that the usage limit is reached, the breaker opens, and the next questions are not sent at all. They go to another engine, or the check does what it does without a model.

But the breaker knew only that one case. A provider that simply did not answer looked healthy to it. Worse, a question that ran into its time limit was counted as answered, and the breaker closed again. So the next question waited 30 seconds too, and the next.

Between 7 and 26 December 2026 this happened 5,979 times. Together the checks waited 68 hours for nothing.

Now a time limit is no answer. After two in a row, with nothing answered for a whole minute, the breaker opens for one minute. In that minute the questions go on at once, to the next engine if there is one. Then a single trial question goes out. If it is answered, everything runs as before.

One question is not turned away by this pause: is this message from a person a stop? If the first check, Jev, gives no answer, Codex is asked. If Codex fails or says nothing for two seconds, which will be nearly every time, Claude is asked beside it, inside the same few seconds. If nobody answers in that time, the message still goes to the session, with the line that it may be a stop.

A question that the agent ends itself, or that got less than ten seconds, counts neither way. The pause is not written down as a usage limit, so the machine still takes new conversations.

The connection itself is not repaired by this. The first two questions still wait. What ends is the waiting of all the others.

To undo the change, revert it.

## A learned skill changes only after another session has read the change

When you ask for the same kind of thing several times, your agent can write down how it does it. That written procedure is a learned skill. Later it corrects the skill, goes back to an earlier version, or takes it out of use. All of this is still being tried out.

Until now the part that wrote such a change also put it in force. A second model looked at some of the changes, but no other session ever read the text, and two kinds of change were read by nobody. A correction that still waited for your yes was even written over the version in use.

Now every change waits. The old text and the new text lie side by side, and a separate session compares them: is the new text right, is it safe, does it fit what the skill is for? If it says yes, the change is made. If it says no, it is never made. Until there is an answer, the skill stays exactly as it was.

The yes belongs to one text. If the new text changes afterwards, or the text it was meant to replace, somebody reads it again. A session cannot pass a change that came out of its own conversation.

Your own taps are different. What you lock, retire or bring back yourself happens at once.

One limit is stated openly. The sessions of an agent share one key. The rule stops a session from passing its own work by mistake; it does not stop one that pretends to be another on purpose.

When a skill does harm, nobody waits for the next round: the reading starts straight away.

To undo the change, revert it.

## A sign-in for somebody elsewhere no longer asks for a browser on the machine it runs on

Your agent can run on more than one machine. Each machine signs in to your accounts by itself.

You can start such a sign-in from where you are, for example from your phone. You get a link, open it, and approve.

But the other machine also opened a browser of its own. Nobody sat there. The window stayed open, once for many hours, and slowed down other work.

Now the other machine is asked not to open one. You get the same link in the same place.

If you start the sign-in for a machine from its own page while you sit at it, it is the same: you click the link you see. A sign-in that is started directly on the machine opens the browser as before.

Nothing else about signing in changes. The same approval is needed, and the same check that the right account was used.

To undo the change, revert it.
