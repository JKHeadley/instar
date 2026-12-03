# Emergency stop keeps the original message

An emergency stop interrupts the work the agent is doing in the conversation. People also use the word “stop” in ordinary requests, such as “stop asking me” or “don’t stop.” An exact emergency command such as /stop still works on its own. For other messages, the agent asks a model whether the person is clearly ordering an emergency stop. It checks who sent the message first. A forwarded message or a message from an unverified sender cannot stop the owner’s work.

Jev makes the first judgment. If Jev is unsure or unavailable, the agent asks GPT-6 Luna. If neither can give a usable answer, the agent delivers the message normally.

When an emergency stop interrupts a session, the agent keeps the original message in the conversation history and includes it in a short acknowledgment. The acknowledgment tells the person whether the agent stopped the session, found no active session, or attempted a stop that did not succeed. Keeping that message in history does not restart the interrupted work.


If a stop request turns up too late, Telegram explains that it could not safely act and asks you to send a fresh command. A retry can show the result of an earlier stop without touching newer work. If the service restarted midway through, it checks the session that was active when you asked. It tells you when it cannot verify the outcome.
