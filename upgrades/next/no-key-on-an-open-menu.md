# The helper for stuck messages presses no key while a menu is open

## What Changed

The helper for messages that were left in the input line presses no key any more while a question or menu is open in the session. It answers only two menus that it knows word for word: waiting for a limit, and going on from the summary of a long session.

## What to Tell Your User

If a session stands at a question of the program, your agent no longer answers it by accident. Messages that are left in the input line are still sent.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the code before this change, five new cases see a key on an open question about a removal, on a question about an installation, on a screen that cannot be read, and a second key on a question that opened after the first. The new cases show questions about a removal, an installation, a change of the model and running work, and the menu of another program. None of them gets a key. Two menus known word for word get one, and only while the known row is the marked one. A longer or shorter label, the same label in a question about a permission, and another second row get none. A menu that opens between two keys does not get the second one. A real draft, also a long one, a numbered one and one below a quoted menu, is still sent.
