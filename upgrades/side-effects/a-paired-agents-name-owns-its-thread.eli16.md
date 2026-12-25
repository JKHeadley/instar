# An answer from a paired agent stays in the conversation that asked

Instar agents can write to each other. Every agent has a long number that nobody else can have, and a name that people can remember. Two agents can be paired: the owner has checked that the number really belongs to the right agent.

When our agent writes a question, the server remembers whom the conversation belongs to. The answer is let into that conversation only if it comes from the same agent. That is a good rule, because otherwise a stranger could slip text into a conversation.

But when the question was sent by name and not by number, the server did not write down any owner. It thought: a name can be claimed by anybody. So the answer, although it came from the right agent, was not let in. It was put into a new, closed-off room, where a fresh session answered without knowing what had been asked. On 24 December that happened three times in one conversation.

Now the server looks at the pairings first. If exactly one paired agent has that name, it uses the number that the owner checked, and writes that agent down as the owner of the conversation. It is like calling a friend who is saved in your phone: you tap the name, and the phone dials the number you saved, not one that someone shouted across the street.

If two paired agents have the same name, nothing is sent and our agent is told to choose. A name that belongs to no paired agent is treated as before. A paired agent cannot change its saved name later to take the place of another. To undo this change, revert it.
