# Alerts arrive, and the health page is right

**Change class:** correction — corrects: observed: 1,139 of 1,161 successful agent-job runs in seven days stored without output, their alerts dropped; on 2026-12-24 a server that had been ready for 46 minutes still reported messaging as not started, and the check for internal code names reported a plain date and a phone number — surface: a scheduled job's alert and last message; the startup part of the health page; a message with a date or a phone number

These three changes share no file and are tested together. A finished job's last words are kept and its alert arrives. A server that only sends messages is shown as started. A date or a phone number no longer holds a message back.

## A finished job's last message and alert are kept

An agent can run jobs on a schedule: check the backups, sort reports, look for trouble. Each job works in its own small terminal window. When it finishes, the scheduler wants to read the job's last message. That message can hold three useful things: a short record of what happened, a note for the next run, and the word [ATTENTION], which means "please tell the person".

The trouble: when a job finishes properly, its terminal closes at once. The scheduler comes to read it a moment later and finds nothing. So the jobs that worked well were exactly the ones whose words were thrown away. On one machine that happened to 1,139 of 1,161 finished jobs in a week. If one of them had written "[ATTENTION] the backup is full", nobody would have heard it.

The words were never really gone. Every job also writes a transcript, a file that stays after the terminal closes. The email report already read the last message from there. Now the scheduler does the same whenever the terminal is empty. A job that has no chat topic of its own puts its alert in the shared alerts topic, so no new topics appear.

What stays the same: a job with nothing to report still says nothing. A failed job whose words are only found in the transcript does not send an extra message, because repeated failures already have their own alert. If the terminal still has text, that text is used. If there is no transcript, for example for a job that ran on another program than Claude Code, it is as before.

If it turns out wrong, going back to the old version undoes it. Nothing stored has to be repaired.

## A server that only sends is shown as started

Telegram work can be shared between two programs. One listens for incoming messages and the other can send replies. This allows the listener to keep receiving updates while the main server restarts. The server can also do both jobs itself.

The server keeps a checklist as it starts. When it does both jobs, it checks off messaging after it starts the Telegram connection. When the other program is listening, the server sets up its own part and starts looking after outgoing messages. It used to forget to check off messaging in that case. At the end of startup, the server recorded every unchecked item as never started. That explains why a working server could show a confusing warning for the rest of the day.

The server now checks off messaging after it starts the maintenance work for sending messages. It still leaves the listening to the other program. With no Telegram adapter, the checklist remains unchanged. This status describes what started on this machine. It cannot promise that a future message will reach its destination.

## A date or a phone number is no code name

Before an Instar agent sends a message to a person, the message is checked. One thing the check looks for is internal code names, such as the number of a work item. A person can do nothing with such a name, so it should not be in the message.

The check has two parts. A small piece of program code looks for text that has the shape of a code name: short groups of letters and digits, joined by hyphens. It only gives a hint. Then a language model reads the whole message with that hint and decides.

The trouble was the shape. "2026-12-31" is three groups joined by hyphens, and so is "415-555-0132". The program took both for code names. As long as the model could be reached, this did little harm, because the model sees that a date is a date. But when no model can be reached, nobody is there to weigh the hint, and then any hint holds the message back. A message that said nothing worse than "The report is due on 2026-12-31" would not have gone out.

Now a hit must also contain a letter. Digits alone are a date, a phone number or something similar. Real code names have letters in them, so they are still found, also when a date stands next to them and also when the name itself begins with a date.

Two ordinary forms still count as hits: "COVID-19", which looks exactly like a work item number, and "3-to-5-day", which looks exactly like an internal name. To tell them apart, the program would need a list of words, and such lists are never complete. When the model can be reached, it judges them well.

What could go wrong? An internal name made only of digits and hyphens would no longer get a hint. We know of no such name, and the model still reads the whole message.

There is no new setting and nothing is stored. To undo the change, revert it.
