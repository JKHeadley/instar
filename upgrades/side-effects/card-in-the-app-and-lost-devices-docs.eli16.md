# A card opens in the app, and lost devices in the docs

**Change class:** correction — corrects: observed: on 27 December 2026 the page was read and asks for a notice also when it is already open inside the app on that phone, so the person waits for a notice to the device in their hand; since 27 December 2026 the docs check of the main branch fails on GitHub because a new command stands in no page — surface: the step "Approve on your phone" of a card on the Work page, inside the app and public documentation

These two small changes share no file and are tested together.

When you use the dashboard inside the app and tap "Approve on your phone", the card opens there at once. You check it and confirm with Face ID or your passcode. This needs a version of the app that can do it; until then the notice comes as before.

The documentation now describes the command that reports lost devices, and a check that had failed since the command landed passes again.

To undo both, revert the change.

## Inside the app, Approve on your phone opens the card at once

You have the dashboard open in the app on your phone. A card waits: pay the deposit for the garden hall. You tap "Approve on your phone".

Until now the page then said: "Waiting for your phone. Tap the notice." But you are holding the phone already. So you waited for a bell to ring in your own hand.

Now the page just asks the app to open this card. You see what is asked, how much and to whom, and you confirm with Face ID or your passcode.

The page does not take the app's word for it. If the app says "done", the page still looks at the server and waits until the decision stands there. Only then does it say "Decided on your phone."

If you close the card without deciding, the page looks once more and then says: "The card closed. You can open it again." And if the page cannot reach the server at that moment, it does not guess. It says that it is checking, and it does not offer to open the card a second time, because your decision might already be there.

If somebody changed the card while you were looking, it is not opened. The page tells you that it changed.

On a computer, or with an older app, nothing changes: you get the notice on your phone. And your PIN still works.

To undo the change, revert it.

## The docs describe the command that reports lost devices

Since 27 December 2026 an agent has a new command. With it the administrator of a Mac can record that devices were lost. The agent's other computers are told, and each has to confirm that it knows. The command was built and released, but no page of the documentation mentioned it.

A check on GitHub looks after exactly that. It counts how many commands stand in the docs and wants at least 60 percent. A command counts fully only when two pages name it. With the new command the share fell to 59 percent, so the check has failed at every run of the main branch since then. That blocks nothing, but a check that is always red hides the next real gap.

Now two pages name the command. The list of commands has a line with its three actions: report, status and withdraw. The page about several machines has a short section. It says who may use the command and where, that the Mac verifies each change, and that a report does not change who has access. Measured with the check itself, the share is 60 percent again and the check passes.

No program changes. Whoever takes this change back gets the failing check again and nothing else.
