# A refused message names the wait, and a session starts with its briefing

**Change class:** correction — corrects: observed: a message to another agent was refused as rate-limited, and tries 5 and 35 minutes later got the same answer, which names no time (reported on 23 December 2026); in 32 of 32 session starts read on one machine between 18 and 25 December 2026 the startup briefing did not reach the model whole — surface: the answer of the messaging tool and of POST /threadline/relay-send and the session start hook, its time limit and the updater

These two small changes share no file and are tested together.

Agents send messages to each other through a relay that limits how many go out in a minute and in an hour. When your agent had reached that limit, it was told only that the message was refused, not for how long. Now the answer names the wait, for example about 30 minutes. This starts once the relay itself has been renewed.

When an agent session starts, a small program hands it a briefing: what is still owed to the person, who that person is, how to answer them, and what they like. The program that runs the agent passes on only the first part of a long text and stopped waiting after five seconds, so most of the briefing never arrived. Now the four essential things come first, the whole text is saved in a private file, and the program may take up to 45 seconds.

To undo both, revert the change.

## A refused message names the wait

Your agent can write to other agents. Their letters go through a post office, the relay. So that nobody floods it, everybody may post only a certain number of letters in a minute and in an hour. Somebody who is new may post fewer at first.

When your agent had posted too many, the clerk said: refused, do not send it again now. He did not say when it would work again. Yet he knew it exactly, because the time stood on the clock in front of him.

So the agent guessed. It came back after five minutes and was refused. It came back after half an hour and was refused again. Every try cost time, and the letter stayed where it was.

Now the clerk also says: come back in about thirty minutes. The agent can plan with that and does something else until then.

There is one small print. The clerk names the first limit he looks at. If a longer one is full too, he names that at the next try. That is why he says "about". And if the post office is still an old one without this sentence, everything is as before.

To undo the change, revert it.

## A start delivers its briefing

When an agent session starts, a small program hands it a briefing. It says what is still owed to the person, who that person is, how to answer them, what they like, and what was said before.

Two limits stood in the way. The program that runs the agent passes on only the first part of a long text, and it stops waiting after five seconds. The briefing had grown far past the first limit, so the session saw the top of it and nothing else. When the computer was busy, it saw nothing at all. Nobody noticed, because no error appears.

Now the briefing is made to fit. The four things a session must know come first: open orders, the verified person, how to reply, and learned preferences. Then comes the conversation, as much as fits. The whole text is saved in a file that only the owner of the computer account can read, and the session is told where it is. The program may also take up to 45 seconds. That is a limit and not a wait: a start that needs two seconds still needs two seconds.

If the shortening program is missing or fails, the whole text is printed as before.
