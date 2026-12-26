# A step back a version works while messages are being delivered, and a run lost to a restart is no alarm

**Change class:** correction — corrects: observed: with live delivery records every rollback was refused, and without them an outdated record would have chosen a much older version; reported on 16 December 2026 and seen again on 24 December 2026: a notice said that a scheduled job was not running, five minutes after the server itself had restarted — surface: going back to the previous version and the notice about scheduled jobs that stay silent

These two small changes share no file and are tested together.

When your agent installs a new version, the version before stays on the disk. A safety lock refused every step back while messages were on their way, because an older version could type a message twice or lose it. Now a step back requested by hand compares the program parts of both versions that handle those messages. If they are the same, the agent goes back; if not, it refuses as before and names the file.

When the server restarted in the minute a scheduled job was due, a notice could say that the job was not running, although its next run was only minutes away. Now the agent waits for that next run first. A job that has really stopped is still reported.

To undo both, revert the change.

## A step back is possible while messages are being delivered

When I install a new version of myself, the version I ran before stays on the disk. If the new one causes trouble, I can go back to it.

There was one catch. While I hand messages to a Codex session, I keep a small record of each one: written, typed, answered. If I went back to a version that reads those records differently, it could type a message a second time or lose it. So a safety lock refused every step back as long as there were any such records. On a busy machine there are always some, so in practice there was no way back at all.

Now I look instead of refusing right away. I take the program files of both versions, find every place that deals with those records, and compare them. If they are the same, the older version will treat the records exactly as the newer one does, and I can go back. If one place differs, I refuse as before, and I say which file it is.

I am strict where I cannot be sure. If a file cannot be read, if a place exists in only one version, or if I cannot tell where a piece of code begins and ends, I refuse or compare the whole file. The locks for other things are asked as before, and the records themselves are not touched.

A second fault went with it. I keep a note of which version I came from. When a new version had been installed in another way, that note was not renewed and could name a version from weeks ago. A step back would have followed it. Now the note only counts if it matches what is installed; otherwise a step back requested by hand goes to the copy that really lies beside it, and one that starts by itself does not happen.

What this does not do: when I would go back by myself after a crash, the old lock still holds as long as there are such records; only a step back requested by hand may use the comparison. And it does not work while my server is stopped.

## A run lost to a restart is not reported at once

An agent has jobs that it does at fixed times, some of them every ten minutes. A check looks whether each job was really done. If one stays away too long, it says: "This job is not running."

Now and then the server restarts, for example after an update. That takes a minute or two. If a job was due in exactly that minute, it is not done. That is no harm, because it is due again soon.

But the check did not know about the restart. It is like a teacher who calls the roll while the school bus is still late, and writes down half the class as missing. A few minutes later everybody is there, but the note has been written.

Whoever gets many such notes stops reading them. Then the one true note is lost among them.

Now the check remembers when the server started. If a job missed one single time just before that, the check waits for its next own time. Only then does it speak.

The check stays strict everywhere else. If a job was already too late before the restart, it is reported as before. If it missed two times, too. And a job that runs only once a day gets no further day because of a restart.

This was tried with a made-up job and a made-up clock.

To undo the change, revert it.
