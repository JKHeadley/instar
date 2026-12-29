# Retry waiting Telegram replies when this computer can send again

A Telegram reply can be ready while the computers running your agent are still deciding which one can send it. In the past, each check during that wait could push the next check further away. A computer could regain permission to send and lose it again before the next check. That could leave a short answer waiting for several minutes.

The agent now keeps the short retries available while the computers settle that decision. When this computer can send again, the next recovery check looks for replies that have never been sent or forwarded. The usual sender still checks permission just before sending.

If a send might already have started, the agent does not use this shortcut. That protects you from a second copy. If the reply is still waiting 30 minutes after it was written, the agent returns it to the conversation that wrote it for review. You do not need to resend your question.

To undo the change, revert it.
