# Asking no longer means standing still

The agent's server passes letters between sessions. Before it types one, it asks the terminal program which program is running in that session. If the answer is not one it knows, it types nothing.

Until now the server stood still while it waited for that answer. One question takes about a hundredth of a second. That sounds like nothing, but the question comes before every letter, and in that time no page loads and no message moves on. In busy minutes the pauses add up.

Now the server asks and goes on working until the answer is there. The question is the same, and so is the rule: no clear answer, no typing.

Two things needed care. First, something can happen while the answer is on its way, for example a menu can open in the session. So the last looks, whether a menu is open and whether it is still the same session, stay right before the typing, as before. Second, a later letter could overtake an earlier one. So letters to the same session wait for each other.

Typing itself still holds the server for a moment. That is on purpose: nothing may slip in between the last look and the first key.