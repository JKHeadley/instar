# A stop that a model only suspects interrupts the session and no longer ends it

You can stop an agent by writing "stop". That is an emergency brake, and it should work at once, even if the agent is busy.

People also use the word in ordinary instructions: "Please stop painting, write a list first." That is not an emergency. It is a new task.

To tell the two apart, a small model looked at each message that was not an exact stop command. It saw only that one message, without the conversation around it. When it believed the message was a stop, the session was ended. The message itself was not handed over. The person read "Session terminated" and had to write everything again.

Now there is one simple rule. Only an exact stop command, such as "stop" or "/stop", ends a session. If the model thinks that a longer message may be a stop, the session is interrupted and gets the whole message. In Telegram a sentence stands in front: "This may be a stop. Read it first; if it is one, stop. If it is not, answer it and go on with your work." The session knows the conversation, so it can tell what was meant.

So a real stop in free words still takes effect quickly, because the running step is broken off at once. And an instruction is carried out and no longer lost.

The rule is the same in Telegram, in Slack and in the app. One gap stays: if a Telegram conversation runs on another computer, its session is not interrupted there, but it gets the message and reads it at its next step.

Whoever wants to be sure that a session ends writes "stop" and nothing else. The change adds no setting and stores nothing new. To undo it, revert it.
