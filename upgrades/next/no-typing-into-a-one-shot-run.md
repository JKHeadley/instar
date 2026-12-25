# A message to a one-shot run is refused at once

## What Changed

Some runs work through one task and never read what is typed to them. A message from another session was typed there anyway and counted as delivered. It is now refused at once, with the reason.

## What to Tell Your User

When one of your sessions writes to a run that cannot read messages, it learns so at once instead of ten minutes later.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted on 24 December 2026 at 23:21 Pacific in the message store of one server: 15 messages to two project sessions that were started as one-shot runs, and 4 to three one-shot jobs. The transcripts of the two sessions show that no typed message entered either of them; they had fetched their messages from the inbox themselves. The new tests send to a one-shot run through the real route: nothing is typed, the sender gets the reason, and the message is in the inbox. A session that reads its window gets its message as before.
