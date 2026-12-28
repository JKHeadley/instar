## What Changed

The Chief of Staff's daily note no longer lists all projects that look finished. It asks about one project per message, at most once a day, with the buttons "Done" and "Not yet". Both record the answer on the project's own Work Board card and follow the path that card already uses. After the tap the message says what was decided and its buttons are gone; a second tap changes nothing. Points that agents can check are not asked in Telegram; they stay on the card. A project without a card, for example because the limit of open cards is reached, is asked with Done alone. The "Can't see" list is no longer sent; the same facts stay in `GET /chief-of-staff` and in the log. The limit of two notes without an answer stays.

## What to Tell Your User

When a project may be finished, I now ask you about that one project, with two buttons: Done and Not yet. I ask at most one such question a day. After your tap the message shows what you decided. With Not yet the project stays open and I ask again after 14 days.

## Summary of New Capabilities

- One question per finished project in Telegram, with Done and Not yet.
- The answer is recorded on the project's own card, and the message shows it.

## Evidence

Between 2 and 23 December 2026 six messages each asked about four to six projects at once; no answer to any of them was found. The change comes with cases for one question a day, the order, the same answer on the card, a second tap that changes nothing, and points agents can check. This note claims no test results; they are in the pull request. Whether it helps is measured by the share of these questions answered within 14 days.
