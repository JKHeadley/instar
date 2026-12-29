# One named word gets a button, and a repair keeps to its own program folder

**Change class:** correction — corrects: observed: on 28 December 2026 questions that named one word came without buttons and had to be typed, and a trial server, started from the private program copy of another agent, repaired that copy for its own Node while the server of its owner ran from it — surface: Telegram answer buttons and server start

These two small changes share no file and are tested together.

Sometimes an agent asks you for one small thing and names the word to send back. Now that word and Not now stand under the message as buttons. A tap is the same as typing the word and gives no extra permission.

The program repairs its database part by itself when it does not fit the running Node. A second server, started from the private copy of another agent, repaired that copy for itself. Now the repair leaves such a copy alone and names the Node to start with.

To undo both, revert the change.

## A question with one named word gets answer buttons

Sometimes an agent asks you for one small thing and tells you which word to send back. For example: carry the box out and reply "carried". In Telegram you then had to type that word. Questions with a yes or no already had buttons, but these did not.

Now you see two buttons: the word the agent named, and "Not now". You can still type whatever you like.

A tap is the same as typing the word. It gives no extra permission. If a payment needs your face or your PIN, it still asks for it.

The agent stays careful. If the message offers a choice, speaks of a special case or asks for something else too, this change adds no buttons. It also never invents an answer: without a named word there are no buttons. A missing button costs you a little typing. A wrong one could give a wrong answer.

To undo the change, revert it.

## The database repair leaves another agent's program alone

An agent keeps its messages and records in small databases. The part of the program that reads them has to be built for the exact version of Node (the engine the program runs on). When that does not fit, the program repairs itself: it fetches the right build and goes on. That is useful after an update of Node.

But each agent has its own private copy of the program, and somebody can start that copy with another Node, for instance to try something out. The repair then changed the copy for the newcomer's Node. The agent that owns the copy went on running, but at its next start it could have found a database part it cannot load.

This happened on 28 December 2026 in a trial. Nothing broke that time: the program files stayed as they were.

Now the repair first looks whose folder it is. In the private copy of another agent that runs under another Node, it changes nothing and says in one line which Node to use. An agent repairs its own copy as before, and a program that is installed once for everybody is repaired as before.
