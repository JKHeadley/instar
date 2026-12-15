# The poller check sees Telegram's "someone else is listening" error

## What this is about

Telegram lets only one program listen for a bot's messages at a time. When two machines both try, Telegram answers the second with an error, number 409, which means "another instance is already listening". If two machines fight like this, messages can be lost or answered twice. If no machine listens at all, messages are not received.

Instar has a check that counts how many of the agent's machines are listening. It is used in two places: a status page that answers "is exactly one machine listening?", and a self-repair step that lets a machine start listening when it is sure nobody else is.

## What was wrong

The check was built to use two kinds of evidence: each machine's regular "I am listening" report, and this machine's own 409 errors. The 409 errors are the stronger evidence, because they prove another listener exists even when that listener's report has gone quiet. But the 409 evidence was never connected. Both places passed "no 409" every time, so a second listener whose reports had stopped could not be seen.

## What changes

The small program that listens to Telegram (the lifeline) now writes a tiny note each time it gets a 409, holding just a count and the time. It resets the count when listening works again. The status page and the self-repair step read that note. A 409 in the last two minutes means "two listeners", and an older note counts for nothing.

## Safeguards

- The note holds no bot token and no message text.
- If the note is missing or unreadable, the check behaves exactly as before.
- "Two listeners" can only stop a machine from starting to listen. It never starts anything.
- An old note expires after two minutes, so a crashed lifeline cannot leave a false alarm behind.

## What you need to decide

Nothing. Undoing it is a single revert.
