# Quiet chats are not sent again, internal calls carry no paid keys, a test is steady

**Change class:** correction — corrects: observed: on 29 December 2026 a quiet chat was sent whole at five of five looks four seconds apart, because a clock time in it had moved; on 29 December 2026 the code of the short internal questions to Claude and of the two sign-in windows was read: both copy the environment of the server, with the paid keys of other providers in it; on 30 December 2026 a complete test run of two finished changes ended red because of one test that had nothing to do with them — surface: the chat list and the messages of a chat in the phone app and on the web and internal calls to Claude and the windows for signing in and the test file of the two worker places

These three small changes share no file and are tested together.

The app asks every few seconds whether a chat has something new. While one computer of the agent was silent, the whole chat was sent again each time, only because a clock time in the answer had moved. Now those times do not count as news. A new message, and a computer that drops out or comes back, still arrive at once.

The short internal questions of the agent to Claude, and the windows it opens for signing in to Claude, start without the paid keys for Grok, Gemini, Google and OpenRouter that may stand in the environment of the server. So none of them can cause a bill by accident. No cost was seen before the change, and signing in works as before.

A test plays through a second computer with two places for work. It invents the time of day, but one small stopwatch in it was real. When the computer was busy at exactly that moment, the test failed although nothing was wrong, and a long run was lost. Now the test holds this stopwatch still as well.

To undo all three, revert the change.

## A chat with nothing new is no longer sent whole again

The app asks every few seconds whether something is new in a chat. To save data it can say which answer it already has. If nothing changed, the agent replies with an empty message, and the app keeps what it shows.

That did not work while one of the agent's computers was silent. Its messages are then shown from the last time it answered, and the answer says when that was. This time moved, although the messages were the same. So the agent took it for a new answer and sent the whole chat again, and again a few seconds later.

Now those times are left out when the agent decides whether something is new. A new message still arrives at once. So does the news that a computer has dropped out or come back, and that its messages are there for the first time.

What the app shows stays the same. The only difference in it: the time of the silent computer may look older than it is until something new arrives. It never looks fresher than it is.

Each person still gets only what they may see, and the comparison is made from their own answer.

## Internal Claude calls and sign-in windows start without paid keys of other providers

Imagine a house with a key cabinet by the front door. Some of the keys open shops where every visit costs money.

A change before this one stopped handing those keys to helpers who come to work in the house. Two small doors were left. One is for messengers who run out with a single short question and come straight back. The other is the little room where somebody shows a membership card to be let in.

At both doors people still got a copy of the shop keys, although a messenger with one question needs none of them. Nothing bad was seen. But one of them could have walked into a shop, and a bill would have come.

Now both doors use the same list as the front door. The keys on it are not handed out. If a new shop comes along, its key goes on that one list, and all doors follow it.

The cabinet itself stays as it is, and the membership card works as before.

To undo the change, revert it.

## A test of the two worker places holds its clock still

A second computer can run our tests in two places at once. Before a place starts its work, the program reads how much memory is free. If more than two seconds pass between that reading and the start, the reading counts as old and the start is refused. That is right: two seconds later another program may have taken the memory.

There is a test file that plays through these two places with an invented computer. It invents the memory, the programs that run, and the time of day. One clock was forgotten: the small stopwatch that measures those two seconds was the real one. Normally the test needs only a tiny part of a second there, so nobody noticed.

Tonight the computer was busy, and writing a small file at exactly that spot must have taken longer than two seconds. The program did what it should and refused the start. The test expected a start and reported a fault. A complete run of 30 minutes was lost, for two changes that had nothing to do with it.

Now the test holds this stopwatch still as well. We tried it both ways: with a pause put in on purpose, the old test fails with exactly the words of tonight, and the new one passes.

Nobody who uses Instar will notice anything.
