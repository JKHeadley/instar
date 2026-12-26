# The state review and the history of a job say what is so

**Change class:** correction — corrects: observed: fourteen reports in the 14 days ending 25 December 2026 described a missing Telegram health field, eight in the last week, and two more described topic checks without Telegram; on 25 December 2026 the sheet of a job said "Last 20 runs" above twenty marks that were all skips, not one of them a run — surface: the daily review of the state files and the sheet of a job on the Schedule page

These two small changes share no file and are tested together.

Your agent looks over its own files once a day. One step asks whether Telegram is connected, but it looked in a report that no longer says so. A working agent could then be asked to investigate a problem that was not there. Now it looks in the list of its own channels, and only if you use Telegram. If that list cannot say for sure, the result is called uncertain and not broken.

The history of a job on the Schedule page was headed "Last 20 runs" even when the marks were skips, that is, times at which the job was not started. It now says "Runs and skips", because it shows both. The marks and "Show all" are the same as before.

To undo both, revert the change.

## The daily state review reads the Telegram connection where it stands

The daily review used to look for the Telegram connection in a general health report. That report can tell you that the server is running but no longer includes the connection field. A working agent could therefore be asked to investigate a problem that did not exist. The review now uses the local list of communication channels. Sometimes another process handles incoming messages. In that case the local list may lack enough information to say whether a message can get through.

I check Telegram only when it is configured. If the local service cannot confirm the connection, I say the result is uncertain. A failed lookup alone cannot tell me that a topic was deleted.

A customized connection check keeps its existing wording and may still refer to the old field. I do not change polling, move topics or send test messages.

Reverting the release changes future installations. To undo an existing update, restore the earlier skill and its matching copies together, preserving any local edits.

## The history of a job is headed "Runs and skips"

On the Schedule page you can open a job and see its history as a row of small marks. A filled mark is a run. A dashed, empty mark is a skip: the job was due, but it was not started, for example because a usage limit was reached.

Above the row it said "Last 20 runs", whatever the marks were. On 25 December 2026 that heading stood above twenty skips, and the job had not run once in that row. It is like a diary headed "20 visits to the gym" in which every line says "did not go".

Now the heading says "Runs and skips". It carries no number. How many entries there are is on the button "Show all", which already had the right count.

Only the words of the heading change. The marks, their colours, what a tap on a mark shows, and the button "Show all" stay as they were.

To undo the change, revert it.
