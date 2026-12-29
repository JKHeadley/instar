# Emergency stop keeps the original message

An emergency stop interrupts the work the agent is doing in the conversation. People also use the word “stop” in ordinary requests, such as “stop asking me” or “don’t stop.” An exact emergency command such as /stop still works on its own. For other messages, the agent asks a model whether the person is clearly ordering an emergency stop. It checks who sent the message first. A forwarded message or a message from an unverified sender cannot stop the owner’s work.

Jev makes the first judgment. If Jev is unsure or unavailable, the agent asks GPT-6 Luna.

When an exact stop command ends a session, the agent keeps the original message in the conversation history and includes it in a short acknowledgment. The acknowledgment tells the person whether the agent stopped the session, found no active session, or attempted a stop that did not succeed. Keeping that message in history does not restart the interrupted work.


If a stop request turns up too late, Telegram explains that it could not safely act and asks you to send a fresh command. A retry can show the result of an earlier stop without touching newer work. If the service restarted midway through, it checks the session that was active when you asked. It tells you when it cannot verify the outcome.

## Change r2 (December 2026): a guess no longer ends the work

- **Only a plain "stop" ends a session, or your plain order to pause this project.** "stop", "/stop" and the other listed forms work at once, as before.
- **A longer message that sounds like a stop interrupts the work and is read.** "Please stop painting, write a list first" breaks off the running step, and the session gets the whole message. It knows the conversation, so it can tell whether you meant a stop or a new task. In Telegram the same happens when the models were asked and could not answer.
- **One gap.** If the conversation runs on another computer, the message arrives there with a warning in front, but the running step is not broken off.
- **You can let the check read the messages before yours.** Then it sees up to three of them and can tell whether "cut that out" means the work or a scene in your film. This is off until you turn it on, because those messages then go to the same models as the message itself.
