# No password dialog in a home without a keychain, and a refused key keeps the old one

**Change class:** correction — corrects: observed: a server start in a home without a keychain opened a password dialog, and a simulated refusal removed an old vault entry before its replacement was saved — surface: the first start of the server on a Mac and two vaults in its keychain

These two small changes share no file and are tested together.

The key to the saved secrets is best kept in the keychain of the Mac. Some accounts have none, and macOS then opened a window that asked for a password. Now the program asks first and keeps the key in a file that only the owner can read. A new key is made only where nothing has been saved yet.

Two vaults deleted the old key before they saved the new one. If the Mac refused, no key was left. Now the entry is replaced in one step and read back, so a refusal leaves the old one in place.

To undo both, revert the change.

## A home without a keychain gets no password dialog

The agent keeps its secrets in an encrypted file. The key to that file is best kept in the keychain, the safe that macOS gives every person.

Some accounts have no such safe: a fresh one that nobody has signed in to, or a folder that a trial pretends is a home. When the program tried to put the key there, macOS opened a window and asked for a password to make a safe. Nobody was sitting at that Mac. The window stayed, and while it stays, clicks in other windows do not arrive.

Now the program first asks whether there is a safe. If there is none, it puts the key in a file that only the owner of the account can read. That way existed already for the case that the safe refuses.

One thing must never happen: a second key while the first one is only out of reach for a moment. Then everything saved under the first key could no longer be opened. So a new key is made only where nothing has been saved yet. If something is there and its key cannot be reached, the program says so plainly and leaves everything as it is.

## Mac vaults keep the existing key when an update is refused

Instar now keeps the previous key when a Mac refuses to save a replacement in either of two vaults. You do not need to change any settings. One vault holds keys for working copies of a project. The other holds keys used for automated repairs.

Previously, Instar removed an entry before trying to save its replacement. In a test where the Mac refused the save, that left no entry. Instar now asks the Mac to update the existing entry in one operation. It reads the value back and checks that it matches before telling the caller the save succeeded.

A locked keychain can also stop a read. Instar now reports the problem and leaves the keys alone. A genuinely empty vault still starts normally. If part of a versioned set of worktree keys is missing, Instar leaves it alone. If first setup stopped before it saved the version, Instar creates a complete set on the next try. It keeps older complete sets with no version.

If the Mac vault fails at startup, the server reports the problem and continues. Sessions use the shared project folder until a successful restart. Each entry is checked separately. If a check fails after a write, the new entry may already be there. Earlier successful writes remain. The change does not restore keys that were previously lost.

To undo the change, revert it.
