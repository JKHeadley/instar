# A message your agent has already received leaves the saved messages

## What Changed

The dashboard recognises the answer to a plain text or a Stop in a Telegram conversation as final.

## What to Tell Your User

A message your agent has already received leaves the saved messages at once.

## Summary of New Capabilities

None. This corrects Send and Stop on the Chats page.

## Evidence

Found by reading the code on 27 December 2026; no report of it is known to us. The cases use invented answers in the form the server gives. A plain text answered with the number of an event leaves the saved list, and a direct Stop with such an answer counts as received. An answer that is only provisional, says no, has no number at all, or belongs to another kind of conversation does not count. In a real browser, against a small server with invented answers, the page of before shows the delivered text twice, once as waiting; the new page shows it once, as delivered.
