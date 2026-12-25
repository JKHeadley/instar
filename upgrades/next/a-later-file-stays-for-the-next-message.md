# A message to a session takes only its own files along

## What Changed

A file you add while a message to a session is still being sent now waits for your next message, and a message with files is sent only once.

## What to Tell Your User

While files are uploading, the text box is locked for a moment. A file can no longer be removed once you have tapped Send.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The shipped page of both versions in Chrome on 25 December 2026, dummy files, every upload held and answered by a stand-in. A file added during the upload: before, sent with the first message; after, still in the tray. Ctrl and Enter during the upload, the second upload answered 0.3 seconds later: before, two messages; after, one. A message without files and one with a file nobody touched: the same in both versions. Ten cases on the shipped page. Eight fail without the change: a file added meanwhile, Ctrl and Enter, Cmd and Enter, the locked text box, an answer nobody expects, a file that cannot be read, a new file while the message before is not confirmed yet, and a connection that drops. Two pass before and after: an ordinary message with two files, and a refused upload that brings back text and files in the old order.
