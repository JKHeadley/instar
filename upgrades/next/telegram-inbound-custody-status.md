<!-- bump: patch -->

## What Changed

A Telegram acknowledgement now distinguishes receipt by Instar from delivery to the session. Waiting, confirmed delivery and expiry updates are off by default, even with notification filtering disabled. Turn on Telegram message delivery status to receive them in the original topic. When Instar can match transcript evidence to the exact incoming message, it can confirm delivery to the session. Older paths without that evidence use the receipt or queue status.

## What to Tell Your User

“Received by Instar” means the service got your message. “Delivered to the session” means Instar confirmed that the session received that specific message. You can turn on these extra updates in notification settings.

## Summary of New Capabilities

Telegram messages have clearer receipt, waiting, delivery, and expiry notices.
