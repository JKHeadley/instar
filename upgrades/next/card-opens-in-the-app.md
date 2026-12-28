# Inside the app, "Approve on your phone" opens the card at once

## What Changed

Inside an app that offers it, "Approve on your phone" opens exactly this card in the app instead of sending a notice to the same phone.

## What to Tell Your User

If you use the dashboard inside the app, the card opens at once when you choose "Approve on your phone". You check it and confirm there. This needs a version of the app that can do it; until then you get the notice as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Nothing was counted. The way through the notice was read in the code of the page. Before relying on this change, walk through the decision in the actual app on a simulated phone and verify the recorded result. The cases use invented cards. The page hands over only which card, which step and which version was shown, never an answer. A word from the app that it is done counts for nothing: the page waits until the server shows the decision. A card whose recipient changed is not opened. If the app closes the card, the page reads the server again and offers the card once more only when it can read that nothing was decided. If the server cannot be read, it says so and offers no second opening. A card that spends without naming a definite sum is not offered. The pictures come from the real page in a real browser with a stand-in for the app.
