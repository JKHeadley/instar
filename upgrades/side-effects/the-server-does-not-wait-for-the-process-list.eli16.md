# The server no longer stands still while it waits for the process list

An agent looks after its running sessions. Every few minutes it goes through all of them and asks: is this one still working, or was it left behind? For that it needs the list of all programs running on the computer, which a small system program called ps provides.

Until now the agent asked for that list and did nothing else until the answer came. Usually that takes a moment. On a busy computer, for example while an app is being built, ps itself has to queue, and the answer took up to 4.4 seconds. During that time the whole agent stood still: no page opened, no message was taken. On 27 December 2026 this happened 48 times between 13:23 and 18:40, 36.6 seconds together. In one of those minutes a list of chats needed 3.5 seconds to open.

Now the agent asks for the list and goes on with other work until it arrives. Only then does it look at the next session, with the list at hand. In a trial the longest pause fell from 384 to 46 thousandths of a second.

Which sessions are ended stays the same. If the list cannot be read, the agent still assumes that a session is working and leaves it alone. One detail differs: when ps is slow, the list may be a few seconds older than before when it is used. The agent watches a session for many minutes before it ends one, so that does not matter. Whoever takes this change back gets the pauses again and nothing else.