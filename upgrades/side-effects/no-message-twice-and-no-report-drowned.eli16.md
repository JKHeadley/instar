# No message is worked on twice, and no report is drowned by copies

**Change class:** correction — corrects: observed: seven times between 25 November and 22 December 2026 one Telegram message was booked and handled twice by one server, 9 to 85 seconds apart; on 2026-12-24 all 1,000 stored reports of one server were automatic, 996 of them copies of four titles, so a report filed by a person was gone within a day — surface: Telegram forward route, exactly-once gate; degradation reporter, feedback list

These two changes share no file and are tested together. The first gives every incoming message one number to be recognised by. The second files the same automatic fault once a day, so that reports people write stay in the list.

## One key for each Telegram message

A small program, the lifeline, receives Telegram messages and hands each one to the server. If the server does not answer within ten seconds, the lifeline puts the message in a queue and sends it again later. That is good: no message is lost when the server is slow or restarts.

To avoid doing the same work twice, the server writes every message down under a number. The trouble was that there are two numbers. Telegram gives each delivery an update number and each message a message number. The first try was written down under the update number. The queue does not keep that one, so the second try came with the message number only. To the server these looked like two messages. Seven times in a month one message was handled twice, 9 to 85 seconds apart.

The same mix-up broke a second thing. A check looks for messages that got stuck and either runs them again or says so. It searched the conversation for the update number, which is never there, so it always answered "unknown" and did nothing.

Now the message number is used first. But one number alone would be dangerous: if the first try failed after the message was written down, the second try would be thrown away as "known", and the message would be lost. So the server also remembers what it did with each message. Passed on: the copy is dropped. Still working: the copy waits in the queue. Failed, or the server has just started and knows nothing: the copy is handled.

## The same automatic fault is reported once a day

When a part of the server cannot work in its normal way, it uses a weaker way and says so. This is called a degradation. Each time, the server filed a bug report, for the people who maintain it and for the server's own list.

That is right for a new fault. But some faults last for hours and occur every minute or two. The server then filed the same report again and again. On one machine the same title was filed 793 times in 23 hours, and four titles made up 996 of the 1,000 reports in the list.

The list keeps at most 1,000 entries and drops the oldest ones that were already sent on. So a report that a person or a session filed was gone from the list within a day, pushed out by copies. And the maintainers received every copy as if it were new.

Now the server remembers when it last filed a fault with a certain reason. If that was less than 24 hours ago, it does not file it again. A different reason is filed at once. If filing did not work, for example because the network was down, the next occurrence tries again. Every single occurrence is still written to the local record, so nothing about how often it happened is lost there.
