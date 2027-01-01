---
title: Searching all chats in the dashboard
---
The Conversations page of the dashboard has a search field that looks through the messages of every conversation that person may see, by words or by meaning. A tap on a match opens the conversation at that message. The page names a computer that did not answer. A team member's search looks only at the computer that answers, and the page says so. If someone asks where a conversation was, search it yourself first and send the link to the conversation; mention the field when they want to look on their own.

Enter search text and open Filters to narrow a word or meaning search by recorded media type, sender (people or agent), or dates. The browser includes both days in the reader's calendar. Media search covers Instar attachments and recorded incoming Telegram media. Slack search rows lack the attachment data. Clear filters repeats the active search. If a search is incomplete, report known computer names and the number of unnamed computers. Treat the count as a lower bound.

On GET /mobile/conversations/search, use media=photo|video|voice|file, sender=user|agent or kind=app|telegram|slack. Pass startAt (inclusive) and before (exclusive) as UTC instants with milliseconds and Z, or use from and through for inclusive UTC dates in YYYY-MM-DD form. A filtered answer counts distinct readable matches before the display limit. Never add counts from separate machines.
