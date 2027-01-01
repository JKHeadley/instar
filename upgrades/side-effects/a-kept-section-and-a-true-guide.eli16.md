# A shorter startup section stays, and the Gemini guide names who is told

**Change class:** correction — corrects: observed: An update replaces edits inside the generated part of CLAUDE.md. A section that was shortened there grew back each time.; The guide promised an alert for long Gemini pauses. The monitor has been reporting them to the agent instead. An old reader of job records had no user any more. — surface: the generated core of CLAUDE.md and its reference files and the description of the Gemini monitor, and the reading of job records

These two small changes share no file and are tested together.

Somebody pins a short note over a long house rule, and the cleaner takes the note down every week. Now the note has its own hook. The long rule goes into the folder beside it, always in its newest wording, and the list on the door says where. Without a note everything hangs as before.

A sign at the bus stop says that a bell rings when the bus is late. But for a while the driver has been calling the station, and no bell rings. Now the sign says so. And an old machine in the corner that nobody has used for long is carried away.

To undo both, revert the change.

## An agent can keep a shorter section of its startup instructions across updates

An agent may need a short reminder every time it starts and the full explanation only occasionally. Editing the generated instructions directly meant losing that reminder at the next update.

With the reference layout, the agent can keep the reminder in a separate Markdown file. Its first line names the section. On refresh the reminder takes that section’s place in CLAUDE.md. The index points to the complete section from the current version.

For example, the short version of Gravity Wells should point directly to .instar/reference/gravity-wells.md. The general table names that file too and no longer sends the reader to principles and practices for it. Check the short version for extra headings and unclosed code blocks. Instar does not review its wording.

Remove the local copy and refresh again to put the current original back.

To undo the change, revert it.

## Instar explains who receives reports about long Gemini pauses

The Gemini guide now tells you who receives a report about a long pause. You can keep your current settings.

When Gemini has no room for another call, Instar can put the call on hold. An optional monitor checks how much time remains in that pause. If the remaining wait reaches the limit you set, the monitor reports it to your agent. The previous guide could leave you looking for a personal alert. The report goes to the agent, and the original time for trying again stays in place. The monitor is off by default.

This update also removes an unused way of reading the record of a scheduled job. An earlier audit used that reader to collect details about the steps a job took. Instar retired the audit but kept the reader.

Scheduled emails have a separate way to find the final reply. For example, if a job checks disk space and then summarizes what it found, that summary still goes into the report. The change leaves existing job definitions, saved transcripts and delivery settings alone.

To undo the change, revert it.
