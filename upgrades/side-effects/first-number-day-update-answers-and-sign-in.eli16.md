# The day of a first number, honest update answers, and remembered sign-in repairs

**Change class:** correction — corrects: observed: in December 2026 the pages of several projects whose deciding number was missing named no day while another number led the page, and called a number with too few cases never measured; an update could be reported as refused while the installation continued, and a second attempt could reach the computer during the first installation; after a restart the list Needs you could ask a person to sign in although another computer had recently confirmed that it could repair the sign-in itself — surface: the page of one project in the dashboard and the reply to an update request for another computer and the list Needs you and its reminders

These three small changes share no file and are tested together.

If the most important number of a project is not measured yet, its page now names the day on which it is expected. Tap "How this is measured" to read why a number is still missing.

When your agent updates another of your computers and the answer gets lost, it now says that the outcome is unknown and does not call it a refusal. It sends the order once and says what to check before trying again.

If another of your computers can repair its sign-in by itself, the list Needs you now remembers that after a restart for up to thirty minutes. If that computer says it needs help, you see the request at once.

To undo all three, revert the change.

## A project page says when its first number comes

A class grows sunflowers. On the wall hangs a board with one big question: how tall is our tallest flower?

Today the board shows only how many seeds were planted, because the flowers are still too small to be measured. The big question stays grey. A child stands before the board and asks: "When will we know?" Nobody can say it, although the teacher wrote the day into the class book long ago.

This change copies that day onto the board: "First number on Friday." When Friday has come and the flower is measured, the line disappears and the height stands there.

On the back of the board one can read why a number is missing. Until now it always said "never measured". Now it says what is true: there is no ruler yet, or only nine of ten flowers were measured and that is too few, and what the teacher wrote about it.

The board does not measure anything new. It only says what the class book already knew.

To undo the change, revert it.

## A lost answer about an update is reported as uncertain

An update can keep running after the computer that requested it stops waiting for an answer. Previously, a lost answer could look like a refusal. That could prompt someone to send the same order again during an installation.

If the answer never arrives or does not say why the update failed, the requesting computer now reports that the outcome is unknown. A timeout along the way gets the same result. The server sends the order once. It does not send another copy when the answer is unclear.

Before trying again, check both the installed version and the running version on the other computer. The new files can be in place while the old version is still running. If both versions already match the requested release, there is no reason to send another order.

If the other computer explicitly refuses the request, you still see its reason. An unknown result can also mean the computer has no usable address. It does not confirm that the update started.

To undo the change, revert it.

## Automatic sign-in repairs are remembered across a restart

If another computer can repair its own sign-in, the Needs You list will remember that after a restart. You do not need to change any settings.

Previously, the list could ask you to sign in while the server was still waiting for that computer to answer. The server now keeps the time when the computer last confirmed that it could handle the repair. It keeps the computer identifier with that time so it can tell which computer gave the answer. This record contains no account name or sign-in details.

The confirmation lasts for up to thirty minutes from the original check. Restarting the server or waiting for a reply never adds time. If the computer says it needs help, the list can show the request again right away. If the server cannot read the record, it shows the request as it did before.

To undo this change, return to the previous version. It ignores the saved confirmations.

To undo the change, revert it.
