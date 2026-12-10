<!-- bump: patch -->
## What Changed
The two bulk approve controls on the Work Board (approve the cards shown, and approve them while asking to start internal cards without asking) now leave alone any card that only the owner's phone may settle, such as a custom app's version card. The single-card console approve already refused these cards; the bulk controls did not check them. The console PIN is readable by the agent, so before this change the agent could approve such a card in bulk and so record the owner's decision itself. Each such card now gets a "phone-only-card" result with no tap, and the response names the skipped cards with one plain line saying why. Other cards in the same request are approved as before.

## What to Tell Your User
If you approve several cards at once from the dashboard and one of them is a card only your phone can approve, that one is left for your phone and the dashboard tells you so. The rest are approved as before.

## Summary of New Capabilities
No new capability. The bulk approve controls refuse phone-only cards the same way the single-card approve does, and say which cards they skipped.

## Evidence
Code reading: the single-card PIN tap route refuses a phone-only card before any tap, but the bulk approve helper called the shared tap function directly, and that function and the Work Board service only stop a phone-only card when its app is stopped. New integration tests drive both bulk routes with a phone-only card and a plain card in one request: the phone-only card gets no tap and is named in the skipped line, and the plain card is approved. Tests are named for the test line; they were not run on the machine that drafted the patch.
