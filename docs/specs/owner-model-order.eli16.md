# Changing the model without losing a conversation

Suppose you have several conversations open. You want the ones using one version of a model to use a newer version. Some of those conversations were started for you. You have never written in them, so the software has no record there of who can change the settings.

You can now give the instruction in your own private Telegram conversation. For example, you can say “All sessions using Opus 4.8 should swap to Opus 5.5”. The server checks that you sent the message yourself. It looks only at matching conversations on that machine. It skips a shared conversation or one belonging to another person.

Changing the model immediately can start a fresh conversation and leave your earlier work behind. The server saves the new choice for the next launch and tells you which settings it saved. If a switch was already scheduled, the earlier request can still take effect.

If the reply fails to arrive, the server keeps a record of the original request. Receiving that same message again cannot apply it to a new conversation.
