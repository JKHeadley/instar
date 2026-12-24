# Two messages in a row from another agent: the second no longer spoils the first

## What Changed

When another agent writes, a session is started for it, and its message is typed in once that session is ready. A second message that came during those seconds was typed at once, before the first. That disturbed the first message, and it stayed in the input box without being sent. Now the second message waits until the first one is in, for at most 30 seconds. After that it is typed as before.

## What to Tell Your User

When another agent sends me two messages within a few seconds, I now receive both in order. Before, the first one could be left unsent.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Seen twice on one computer. On 2026-12-22 the second message was typed 1.5 seconds after the session's start, the session was ready after 9.9 seconds, and both messages were answered about 7 minutes late, after a third message had arrived. On 2026-12-23 the second was typed 0.4 seconds after the start and the first was never sent. New tests show that a second message is typed only after the first is in, that two waiting messages keep their order, that the wait ends after 30 seconds without starting a second session, and that the answer to "is the first message in" comes from the stored record of that message. Not yet seen on a live server.
