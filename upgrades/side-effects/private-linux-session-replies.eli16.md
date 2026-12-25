# Replies of private sessions on Linux reach the server again

When memory privacy is on, a conversation runs in a closed room of its own. On a Linux machine that room has its own small network. The only way out to the agent's server is a door-keeper program, the sandbox's proxy. To send an answer to a person, the session starts a small script, and that script uses the program curl to hand the text to the server.

There was already a note in the room that told curl to use the door-keeper. Since 14 December the reply scripts tell curl to ignore all such notes, for a good reason: a personal curl setting on somebody's computer should never be able to change how an answer is sent. But the useful note was ignored too. Curl then knocked on a wall where nobody listens, and the answer was refused.

This was seen on 24 December: a session needed more than four minutes and several tries before the person got the answer.

Now the script says to curl itself what the note said: here, use the door-keeper. It does so only in a session that is private and has our own curl folder, which exists on Linux only. Everywhere else the script works exactly as before.

The new test starts the real scripts with the real curl. It checks both sides: a private session on Linux goes through the door-keeper, and every other session goes straight to the server.
