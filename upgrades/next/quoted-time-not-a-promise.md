<!-- bump: patch -->
## What Changed
A time written inside quotation marks, for example when your agent quotes a sentence such as "I will send it by 05:00", is no longer read as a promise or a deadline. Your agent will no longer be told an update is late just because it quoted an example.

## Why
At 05:18 PT on 11 Dec, a quoted example in a status message raised a false "promised update late" notice in a conversation a person reads.

## What Stays the Same
Every time that is not inside quotation marks is read exactly as before, both for promised updates and for orders between sessions.

## What to Tell Your User
You may see fewer false "your update is late" reminders when your agent quotes an example with a time in it. Real promises are still tracked.

## Summary of New Capabilities
Times inside double quotation marks are ignored by the promised-update watcher and by order capture.

## Evidence
Unit test tests/unit/promised-time-quoted-span.test.ts, using the real messages from 11 Dec: the quoted 04:14 correction raises no promise and no due time, with straight or curly quotes. The Chief's unquoted 05:00, a real unquoted order and a real unquoted promise are read exactly as before. A quoted example does not hide a real promise later in the same sentence.
