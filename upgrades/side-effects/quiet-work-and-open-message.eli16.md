# Quiet work goes on, and an open message outlives its computer

**Change class:** correction — corrects: observed: a report (0cb32aad) of 25 December 2026, 03:46 UTC, of a session that was closed after 15 minutes at its prompt although its long piece of work still had 28 hours to go; on 25 December 2026 reading the code showed that a message fetched by the leading machine is known to no other machine that would give it in again, if the leading one goes away before the answer — surface: the closing of idle sessions and what a machine does with open messages when it takes the lead

These two small changes are tested together. Both touch the same file, in places that have nothing to do with each other.

An agent can be told to work by itself for two days, and in between its session is quiet for a while. The server closes quiet sessions: one that belongs to a conversation after a day, any other after a quarter of an hour. Once the list of the message services had lost an entry, and a session with 28 hours of work left was closed after 15 minutes. Now the number that the session itself carries counts too.

The leading computer fetches each message once. If it went away before the answer, nobody else knew that somebody was still waiting. The other computers already got a copy of the newest rows every few seconds, but nothing read it. Now the computer that takes the lead looks there and takes over what a person wrote since the last answer, once, as one message.

To undo both, revert the change.

## An idle session with active work is not closed

An agent can be told: work on this by yourself for the next two days. In between, its session is sometimes quiet for a while. It has finished one step and the next has not begun.

The server closes sessions that stand still, so that no forgotten ones pile up. There are two limits. A session that belongs to a conversation may be quiet for a day. Any other is closed after a quarter of an hour.

How does the server know which kind it is? It asked the message services: do you know this session? After a restart of the machine one of them had lost the entry. So the answer was no. The server took the session for one that belongs to nobody and closed it after 15 minutes. At that time 28 hours of its work were left.

It is like a cloakroom that throws a coat away because the list is missing, although the owner's name is sewn into it.

Now the server also looks at the name in the coat. Every session of a conversation carries the number of that conversation. If the services do not know the session, this number counts.

That helps twice. The session gets the long limit. And the server can find the work that belongs to the conversation, and sees that it is still active.

A scheduled job that only reports into a conversation does not count as that conversation. It is closed as before. And when the time of the work is over, the work no longer protects the session.

To undo the change, revert it.

## A new leading machine takes over the message the last one left unanswered

Change class: correction — corrects: observed: on 2026-12-25 reading the code showed that a message fetched by the leading machine is known to no other machine that would give it in again, if the leading one goes away before the answer — surface: what a machine does with open messages when it takes the lead

Imagine a reception desk with a list of open letters. The receptionist takes each letter from the postman, writes it on her list, and crosses it off when the answer goes out. The postman brings every letter only once.

Every few seconds she also sends the other branches a copy of what was last written in each file. That was meant for the day her desk burns down. But nobody at the other branches ever looked into the copy.

So if her desk burnt down with an open letter on it, the letter was gone. The branch that took over got the file later on, but did not know that somebody was still waiting.

There were two more faults in the copy. It did not say who had written a line, the customer or the office. And when the receptionist came back from a break she started to number her copies at one again. The other branches thought these were old ones and threw them away.

Now each line says who wrote it, and a new count is understood as a new count. The branch that takes over looks into the copy once. Are the newest lines of a file from a customer, less than an hour old, with no answer after them? And has the file moved to another branch since? Then these lines go on the new list of open letters, as one letter, oldest first, each with its time.

From there on everything is as it was. It is checked once more whether an answer went out. If not, the letter is carried to the right room once, with a stamp that says "delivered again". If nobody reacts to it at all, the customer is asked to send it again.

Letters from other offices and notes from machines are not taken over. Only letters from people. An order such as "stop" or "/new" is not taken over either: the reception desk carries those out itself, at once. And what a customer wrote before a "stop" is not taken over: they stopped it.
