---
title: One card to start waiting agent-only cards
---
The owner can let waiting agent-only work cards start without approving each one, with one card and one Face ID tap. The server builds that card from the live board: it names exactly which cards would start, how many stay paused, and what Approve does. It is sent only when a phone has already turned on approvals, and it can be approved only with Face ID in the Instar app (never by PIN or a typed reply).
The tap starts exactly the cards shown, with the content shown. Cards created afterwards start by themselves only if they send nothing outside. Anything outward still asks. It can also be sent when no card waits: it then covers new cards only. If any listed card changes before the tap, nothing is approved; a card with the current list is sent, at most three times in one window.
- Preview the card without sending it: `curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' http://localhost:{{port}}/trust/board-policy-bound -d '{"dryRun":true}'`
- To quote the owner's own earlier words, name the message: `"ownerQuote":{"topicId":N,"messageId":M}`. The server reads the words and date from the logged message and refuses (`quote-not-verified`) unless it is the owner's own, non-forwarded Telegram message of at most 200 characters. `ttlMinutes` defaults to 120, and the maximum is 720.
- A "no-approver" answer means no device has turned on approvals. Tell the owner that plainly. Do not resend.
Saving the strict setting from the Work page takes this approval back. Where Telegram is set up, the owner is told in one line there.
