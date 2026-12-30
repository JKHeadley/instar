# An owner who uses only the app also hears that there is no online backup

## What Changed

Where no Telegram conversation exists, the messages about the online backup go into the newest private app chat the owner has written in: no backup yet, stopped, works again. The phone gets the push of an ordinary answer. The same notice is stored once in a chat on one day (UTC), also after a crash, and pushed once.

## What to Tell Your User

If you use only the app, your agent now tells you there when it has no online backup, and reminds you once a week. Answer "set up the backup" to start it, or "no backup" and it stops asking.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: a throwaway agent without Telegram and without a backup writes the reminder once into its app chat. Three cases use invented chats and texts. One runs a real server without Telegram: the reminder lands once in the chat the owner wrote in, not in a newer empty one, and the push service is asked once; a week later it goes to the other chat because the owner has written there; the same notice twice in a chat on one day is one message and one push asked for; a shared chat gets none; a machine that no longer leads sends none. One counts the weekly pace when the message stands in the app, and the retry when it stands nowhere. One holds that the server takes this way only without a Telegram conversation. Without the change all three fail. The first of them cannot run without the change, because it calls the new function; it is not called proof of the old fault.
