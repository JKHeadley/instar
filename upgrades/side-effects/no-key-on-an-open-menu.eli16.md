# The helper for stuck messages presses no key while a menu is open

Sometimes a message for a session stays in its input line and is not sent. A helper looks for that and presses Enter.

When the program asks a question, it shows a menu, and the marked row begins with the same sign as the input line. The helper took that row for a message that was never sent. It pressed Enter, and so it chose the first answer, which is often "Yes". Nobody had said yes. Some of these questions were about removing files.

Now the helper looks whether a menu is open. It looks when it finds the text, and once more right before each key, because a menu can open in between. If a menu is open, or if the screen cannot be read, it presses nothing. The program then ends its own question about a command with a no after a short while, and the session goes on.

Two menus do not end by themselves. One asks whether to wait for a limit, the other whether to go on from a summary. Without an answer the session would stand still. So Enter still goes to these two, but only if the whole row and its menu are the known ones, word for word. They wait or go on. They install, delete and change nothing.

For example, think of a helper in an office who posts letters that were left on the desk. A contract that waits for a signature also lies there. The helper may post the letters, but must not sign the contract.

To undo the change, revert it.
