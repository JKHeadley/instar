# A file your agent sent stands in the message record

## What Changed

A picture or file that an agent sends with the installed Telegram part of Instar now leaves one line in the message history, with its caption.

## What to Tell Your User

Nothing to do. Pictures sent before this change get no line afterwards.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation the next picture an agent sends with the installed Telegram part is looked up once in the message record: one row with its caption. A photo sent from the app must still stand there once. Nothing is sent for this. A picture that an agent sends with the installed Telegram part leaves one line in the history. The "last message" of a conversation shows it at the latest after the next restart. The mirrored copy of a person's own pictures stays without a line. The tests use the real adapter and its real record file, with a stand-in for the network: one photo leaves one row with its caption, two files sent together leave one row, a refused send and a file that was only noted quietly leave none. The function was also tried by hand before and after the change with made-up data, with the same result. No new picture was sent to a person for this.
