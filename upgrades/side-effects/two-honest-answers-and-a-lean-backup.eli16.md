# Two honest answers in Telegram and Slack, and a leaner hourly backup

**Change class:** correction — corrects: observed: a report (62a6ab9b) of 21 December 2026 of a file over 20 MB that can never be fetched, while the owner was told that it had arrived; a report (1a7203de) of 21 December 2026 of two replies into Slack that ended as uncertain after 35 seconds although the message appeared later; the hourly backup into git took in the whole kept copy of the installed version, and the next start had to work it off file by file — surface: the answer to a file sent in Telegram and the script that sends a reply into Slack and the kept copy of the installed version

These three small changes share no file and are tested together.

If you send your agent a file of more than 20 MB in Telegram, the agent cannot fetch it, because Telegram does not allow it. Until now the answer was "Received" or the request to send it again. The agent now tells you the limit and asks for a smaller file or a link.

When your agent replied in Slack and the server took longer than 35 seconds, the agent stopped waiting and could not say whether the message had arrived. It now waits as long as the server may work on it, as it already does for Telegram. Scripts you have changed yourself stay as they are.

The hourly backup into git no longer takes in the spare copy your agent keeps of its installed version. On some agents this had made starts take many minutes. If git has already taken in an older copy, those files stay there until that copy is replaced, so one last long clean-up may still come.

To undo all three, revert the change.

## A file that is too large for Telegram bots is answered with the reason

Imagine you give a messenger a parcel that does not fit through the door. Until now the messenger said: received! But the parcel still stood outside, and nobody could open it.

Sometimes he said: please bring the same parcel again. But it does not fit the second time either.

Now he says: this parcel is too large for the door. Please bring a smaller one, or tell me where I can find it.

He says it only when he has really tried and when the size stands on the parcel. If something else went wrong, he says what he always said.

It is like a letter box with a small slot: a big parcel does not fit in, and shaking the box does not help. It helps to say so at once. Then you can send a smaller file or a link, and you do not wait for an answer about something that never arrived. Everything that fits comes in as before.

To undo the change, revert it.

## A reply into Slack waits as long as the server may need

Your agent writes a letter into Slack and gives it to a clerk. The clerk reads it once more before it goes out. That can take up to two minutes.

But the agent hung up the phone after half a minute. So it never heard whether the letter went out. It could only say: I do not know.

For letters to Telegram the agent already waits long enough. Now it does the same for Slack, and hears the answer.

If the line really breaks, it still says honestly: I do not know.

Why does the clerk read the letter again at all? So that no secret and no nonsense goes out. That is good and stays so. It just needs a little time.

What is better for you: the agent no longer has to guess, and it is less tempted to send the same letter twice. Nothing gets slower, because the agent only waits when the answer really takes long.

To undo the change, revert it.

## The kept copy of an update stays out of git

Your agent keeps a spare copy of its own program, like a spare key.

Every hour it also writes down everything that has changed, in a big diary. By mistake it wrote the whole spare copy into the diary too: thousands and thousands of little pages. When the spare copy was exchanged later, the agent had to cross out every page one by one. In that time it could not start properly.

Now a small note lies in the box with the spare copy: do not write this down. The diary reads the note and leaves the box alone.

Pages that are already in the diary stay there until that spare copy is exchanged. So the crossing out may happen one last time.

The spare copy itself is still made and still checked, because it helps when a new version does not start.

To undo the change, revert it.
