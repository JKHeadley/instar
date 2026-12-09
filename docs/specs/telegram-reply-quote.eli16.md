# Telegram replies carry the message they answer — in plain words

When you reply in Telegram to one of the agent's older messages (swipe to reply, or long-press and Reply), Telegram tells the agent's server which message you were replying to. Until now the server kept only that message's number and threw away its words, so the agent saw just your new line. If you answered "yes" to a question it asked an hour ago, the agent had to guess what "yes" was about, and it could act on the wrong thing.

This change keeps a short copy of the agent's own message — at most 300 characters, all on one line — and shows it to the agent just before your reply, like this: [replying to your earlier message: "Shall I restart the server?"]. The agent then knows exactly which message you meant.

Safeguards. It only ever quotes the agent's own messages. If you reply to another person, or to a different bot, nothing is copied, because their message might hold a password you typed earlier or words that were never meant for the agent. The copy goes only into what the agent reads; it is not added to the message itself, so the parts of the system that act on your exact words — the "yes" that confirms a settings change, slash commands, and the emergency stop — see exactly what you typed, nothing more.

What it does not do. A reply that arrives while the agent's session is still starting, or that waits in the queue, is delivered as before without the quote. That is how every reply works today, so nothing gets worse; it just does not get better in that case yet.

Nothing changes for you: no setting to turn on, nothing to approve. Undoing it is a single revert.
