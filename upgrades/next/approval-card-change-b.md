<!-- bump: patch -->

## What Changed

A Telegram approval card for an everyday tool request can carry one Approve button. Everyday means opening, updating or merging one pull request on JKHeadley/instar. The server posts that card in the topic of the session that asked, or in the general topic when there is none. The owner's own tap on the current card approves that one action once. Every other request keeps its present path.

The switch is `trustJourney.telegramApproveTap`, on by default. Migration adds it only when it is missing and keeps an existing `false`. A change takes effect after the server restarts. A forwarded tap also needs the new lifeline, which the ordinary install restarts.

## What to Tell Your User

After this version is installed, an approval card for opening, updating or merging a pull request on Instar's own code appears in our normal conversation with an Approve button. Your tap approves that one action, once. Everyone in the group can read the card, but only your account can approve it.

If you would rather type, send approve and the code in our private chat. I send a card there, and your reply to it approves the request. All other requests work as they do today.

A tap shows that your Telegram account approved. It does not prove that you pressed the button, because I can use that account too. If you do not want the button, tell me and I will turn it off. That takes effect when my server restarts.

## Summary of New Capabilities

- One Approve button on Telegram cards for three everyday pull request actions on Instar's own repository.
- A typed card in the private chat on request, when the owner sends approve and the code there.
- One setting that turns the button off.

## Evidence

The change adds 79 new unit tests in two files, plus integration tests of the Telegram route and one end-to-end test that restarts the server's trust record. They cover the owner's tap, another person's tap, wrong or replaced cards, simultaneous answers, the private card and the switch.
