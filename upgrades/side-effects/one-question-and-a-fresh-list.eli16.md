# The update notice asks one question, and the pairing page shows a fresh list

**Change class:** correction — corrects: observed: a review of the update notice on 26 December 2026 found a request for a lasting permission beside the choice of one update; on 26 December 2026, seen in Chrome with made-up devices, a phone that was still paired kept the line that the owner was asked, and no Remove button, until the page was loaded anew — surface: the update notice when automatic updates are off and the list of paired devices on the pairing page

These two small changes share no file and are tested together.

If you have turned automatic updates off, your agent tells you when a new version is there. The notice asked two things at once: whether to install it, and whether to turn automatic updates back on. Now it asks only whether to install this version, and says that automatic updates stay off. If you do not answer, nothing is installed.

For some devices the owner has to confirm a removal first. The row on the pairing page then said that the owner was asked, and stayed like that, also when the phone was still paired. Now Check again reads the list and shows what it says: if the phone is gone, its row goes, and if it is still paired, Remove is back. Check again itself asks nobody.

To undo both, revert the change.

## The update notice asks one question

If you have turned off automatic updates, you can still choose to install an update when it suits you. The old notice asked about two decisions at once. It offered to install the update and suggested turning automatic updates back on.

The revised notice tells you which version you are running and which version is available. It asks whether you want to install an update now and explains that automatic updates would stay off. You can leave the notice unanswered. Receiving it does not install anything.

Only the wording changes. The computer remembers sending the notice until it restarts or clears that reminder. You may see the same notice again after a restart. If another version comes out while you are deciding, the installer can pick up that newer version when no version is specified. The number in the notice tells you what was available when the notice was sent.

To undo the change, revert it.

## On the pairing page, Check again brings Remove back

The pairing page lists the devices that are paired with your agent. For some devices the owner has to confirm a removal in a private chat first. The row then says "Not removed yet. The owner was asked." and its button is called Check again.

Until now this row stayed as it was. If the phone was still paired, Check again did not bring the Remove button back. Locking and unlocking the page did not help either. Only loading the page anew did.

Now Check again reads the list and shows what it says. If the phone is gone, its row goes. If it is still paired, Remove is back. Check again itself asks nobody.

That Remove is back does not say what the owner decided: the question may still be open. If you press Remove once more, the owner gets a new question and the earlier one ends, so only one is ever open for a device.

To undo the change, revert it.
