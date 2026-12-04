# What Your Agent Sees When You Reply in Telegram

Telegram lets you tap Reply on a particular message, which tells the person reading your reply what it refers to. Inside Instar, the same reply could reach the agent as a line of text without that link. If you wrote “Yes, use that one,” the agent might have to ask which earlier message you meant.

This change gives the agent the original Telegram message ID. When Telegram supplies enough information from the same conversation, the agent also sees the author's name and a short excerpt. A reply still reaches the agent if Telegram can only supply the ID. If the server has to hold the reply and deliver it later, the context travels with it.

The quote is screened for credentials and added after Instar checks whether the current message contains a command or an approval. A command inside the quote is therefore treated as part of the older message. The tests exercised both routes Telegram uses to deliver messages to Instar, including delivery after a delay. Shared checks and the first observed reply on the deployed build are still pending.
