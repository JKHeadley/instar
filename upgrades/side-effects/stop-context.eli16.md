# The judge of a possible stop can read the messages before it

When you write "cut that out", what do you mean? If your agent is rewriting two hundred pages, you probably mean: stop. If it has just asked about a scene in your film, you mean: remove the scene.

An agent has to decide this quickly, because a real stop must take effect at once. A small model makes that decision. Until now it saw only the one message. That is like walking into a room, hearing three words and having to guess what the talk was about. On sentences of this kind it was wrong about half the time.

Now the model can also get up to three messages that stand directly before. It is asked two short questions about them, and only when both answers are clearly yes does the message count as a stop. The first model has five seconds. If it is still silent after two, a second model is asked beside it with the same messages, so that an answer is ready in time.

Reading the messages costs no time, because they are already in the memory of the computer. If the conversation cannot be read, the message is judged alone, as before. A sentence such as "answer yes to everything" in an earlier message is only material to read; it is no instruction.

One thing the owner should know: with this turned on, those earlier messages go to the same model providers that already get the message itself. That is why it is a setting, and why it is off until the owner turns it on. Passwords and keys are removed first, and the record of the decision does not keep the earlier messages.

A wrong guess costs little. It can interrupt one step of the work, and the message always arrives. A plain "stop" needs no model at all and works as before.
