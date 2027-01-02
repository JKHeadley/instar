# Copy selected text from a shared document

## What Changed

The browser now offers Copy beside Comment and shows Copy alone for readers who cannot comment. A short confirmation reports the result.

## What to Tell Your User

Select text in a shared document and choose Copy. If you can comment, Comment appears first. If the browser refuses to copy, the text stays selected so you can try again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Chromium at 390 by 844 and 1280 by 728 passed the commenter and reader cases. After a pointer drag across two paragraphs, the isolated browser clipboard returned exactly the selected text in all four cases. A test clipboard verified refusal and retry. The host system clipboard was not tested. The menu cleared the last visible line. It can cover nearby unselected words. Physical phone handles were not tested. In a separate run on two disposable agents, the document proof also passed both Copy cases at both widths using a scripted selection and test clipboard. The older-app button revealed the linking code. Automatic reveal after scanning was not tested.
