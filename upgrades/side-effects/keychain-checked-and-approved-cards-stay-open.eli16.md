# Saving a key checks its keychain first, and an approved card stays open until its result is recorded

**Change class:** correction — corrects: observed: on 28 December 2026 a Mac requested a password when a store could find no keychain, and in a test a Work Board card closed right after its Approve tap on evidence written before the tap — surface: unattended writes to the keychain of a Mac, and Work Board cards

These two small changes share no file and are tested together.

On a Mac your agent keeps its keys in the keychain. When a program found no keychain, the Mac asked for a password while nobody was there. Now each program names the keychain it means and first checks that it is there; if not, it saves nothing. A locked keychain can still ask.

When you approve a card, your agent could call it done at once with something it had written before your tap. Now the card stays open until the agent has recorded what came out. You do not tap anything extra.

To undo both, revert the change.

## Storing or deleting a credential names the keychain

A Mac can keep several keychains. A program that leaves the choice to macOS can ask for a password when there is nowhere to save an entry. This happened during unattended work. The logs did not identify the program that started the request.

Instar now checks the destination before changing an entry. A renewal uses the login keychain that supplied the sign-in. Other updates follow the existing entry. A new entry needs an available destination. If Instar cannot establish where to save it, the save stops. A locked keychain can still ask you for a password.

A failed check after renewal can leave the result uncertain. The next usage check reads the saved sign-in again. If removal of a temporary copy fails twice, the copy may remain. Instar reports that separately.

The playbook checks that a new version exists without opening the protected key. If the first actual read fails, it can return to the previous version. The tests simulated the Mac commands. They did not operate on real credentials.

To undo the change, revert it.

## An approved card stays open until its result is recorded

Suppose an agent asks you to approve booking a venue. While it waits, it writes on the card that the venue is free. You tap Approve. The agent could then call the card done at once, and the card closed. Nobody had written whether the booking worked.

Now the card stays open. What the agent wrote before your approval is kept, but it does not count as the result. The agent does the work, records what came out, and only then can the card close. You do not tap anything extra.

If you take an approval back and give it again, the agent checks the result and records it once more.

The check cannot tell whether the recorded result is true. You can still reopen a finished card.

There is nothing to switch on, and no page looks different. To undo the change, revert it.
