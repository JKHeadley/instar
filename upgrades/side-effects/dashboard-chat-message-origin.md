# Dashboard message details

The Dashboard displays the server's message-origin line beneath agent messages. It uses the contract in section 4 of the message-origin spec. Telegram history requests opt in to origin data. App and Slack history use the same rendering path.

## Side effects

- **Over-block** — The browser omits empty, oversized or malformed lines and requires an explicit agent row and a recorded origin. Older servers and peers can therefore leave the line blank.
- **Under-block** — The line is rendered as plain text. An already-open conversation can retain older details until a history response carries the current display settings. A definitive miss or disabled display clears a previously held line.
- **Abstraction** — The server owns attribution and display settings. The Dashboard consumes the supplied text and includes it in the message repaint signature.
- **Signal and authority** — Message details are informational. They cannot grant access, alter delivery, or change a server setting.
- **Judgment points** — Retention across partial history replies is deterministic and uses the recording status and display settings returned by the server.
- **Rollback** — Revert the Dashboard change to remove the line and its Telegram history opt-in. The server contract remains available to other clients.
- **Verification** — The focused chat model and page suites cover the history and rendering code paths. Earlier phone and laptop browser checks exercised Telegram and App fixture conversations. Live Studio validation follows publication.

## 6b. Operator-surface quality

The message remains the primary content and the existing conversation controls retain their placement. The details line sits below the message as secondary text. It displays human-readable machine and engine names with the model name supplied by the server. No destructive action is added or promoted. The line wraps at phone widths, as exercised in the earlier Telegram and App browser checks.

## 6c. Delight the user

The same synthetic Telegram conversation was rendered before and after at 390 and 1150 pixels. The message remains visually primary, with the attribution and timestamp grouped below it. Send remains visible, and the attribution wraps within the bubble without introducing horizontal scroll. The line uses the server's wording and omits raw identifiers from the main message. This change affects Dashboard Chats and follows the server's shared format for Telegram and native clients.

- Before: /Users/dabombstudio/.instar/agents/echo/.instar/state/handoffs/dashboard-message-details-127504/phone-before.png
- After: /Users/dabombstudio/.instar/agents/echo/.instar/state/handoffs/dashboard-message-details-127504/phone-after.png
- Before: /Users/dabombstudio/.instar/agents/echo/.instar/state/handoffs/dashboard-message-details-127504/laptop-before.png
- After: /Users/dabombstudio/.instar/agents/echo/.instar/state/handoffs/dashboard-message-details-127504/laptop-after.png

## Second-pass review

**Reviewer:** Independent visual review subagent, visual_review.

Concur. The reviewer opened phone-before.png, phone-after.png, laptop-before.png, and laptop-after.png. The message stayed primary at both widths. The source line and timestamp were readable without clipping or overlap, and Send remained visible. The pictures use fixture data.
