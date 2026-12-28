# A chat opens while a machine is silent, and a test believes only its own server

**Change class:** correction — corrects: observed: on 27 December 2026 the topic list and the opening of a Telegram chat over all machines waited the full two seconds at every read while one machine gave no answer; on 27 December 2026 a full test run was red because a test talked to the server of another test on the same port — surface: the topic list and the newest page of a Telegram chat over all machines and twelve test files that start a server

These two small changes share no file and are tested together.

While one of your computers is silent, only the first opening of a Telegram chat or of the topic list still waits up to two seconds. After that they open at once with what that computer said last, and its new messages appear as soon as it answers.

Tests that start a server take a port that nobody else is given and believe only their own server. The agent itself does not change through it.

To undo both, revert the change.

## A chat and the topic list open while a machine is silent

Your agent can live on several computers, and the messages of one chat can lie on more than one of them. When you open a chat, the computer you ask calls all the others and puts the answers together.

Until now it waited for each of them. If one computer was asleep, it waited two full seconds, every time you opened a chat. The list of topics did the same.

Now it remembers the newest page each of the others gave last. If one does not answer in time, that page is shown, and the question goes on in the background. From then on nobody waits for that computer until it answers again. When the answer comes, the next look has it. The answer also says which computer is still missing, so an app can ask once more by itself.

Who may see a chat is asked first, before anything remembered is touched. If the other computer says no, its remembered pages are thrown away.

If you scroll back to older messages, it waits as before, so that no message is left out.

To undo the change, revert it.

## Tests that start a server believe only their own server

Some tests start a real server of the agent, just as a person would, and then ask it questions. Such a server needs a port, which is like a house number on the computer.

The tests asked the computer for any free number, gave it back at once and told the server to use it. The server needs a few seconds to start. In that time another test, running beside it, could ask for a free number and be given the very same one.

That happened on 27 December 2026. The first test asked at the door whether its server was ready. A stranger answered yes. A moment later the stranger had moved out, the next question found nobody, and the whole run counted as failed.

Now the tests share one small helper. It picks a number from a range that the computer never gives out by itself, so another test cannot be handed the same one. It also asks for a name at the door: only the server that knows the secret word of this test and names this test's own project is believed. If the number is taken after all, the server is started once more with a new number.

Two new cases play the stranger: one that answers and goes away, and one that stays. Nothing changes in the agent itself.
