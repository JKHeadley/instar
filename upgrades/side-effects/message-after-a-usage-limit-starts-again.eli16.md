# A message after a usage limit starts the conversation again

Instar runs its sessions on subscription accounts. An account has a usage limit, and when it is reached, a session on it can end.

If you then wrote to that conversation, nothing came back to life. You got a red notice saying that the session had died, with a line of internal detail and three account commands. You had to understand accounts, or write a second time.

That was odd, because every other ended session starts again when you write to it. The restart stood right next to this case in the code and was only switched off for it.

Now your message starts the conversation again. If another connected account has room, it goes there, and the history goes along. The account that has just ended is chosen last, because its stored reading can be a few minutes old and still show room.

That is a preference and not a ban. The account that has ended is not marked as full for anyone else.

In one case nothing starts: every account reads full. Then the answer says exactly that. It gives the time of the next reset, with the time zone, if it is known. It also says that nothing will come back to your message by itself, so please send it again. It does not promise that there will be room at that time.

Sometimes nothing says whether the limit still holds. That is so when you have only one login, or when the accounts cannot be read. Starting at once would promise an answer that may never come. Not starting at all would lock the conversation, even after the limit has passed. So you are told once that the limit may still hold, and that your message has not been started on. Any further message then starts the conversation, and the new session can read the one before.

To undo the change, revert it.
