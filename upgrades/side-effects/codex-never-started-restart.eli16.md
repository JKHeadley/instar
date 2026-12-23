# A stuck Codex conversation is restarted

Instar can run conversations on Codex. When one starts, Instar types the first message and Codex then reports a number for the conversation. Instar needs that number to be sure that later messages really arrive.

Sometimes the first message is typed but never sent. Then no number is ever reported, and Instar refuses every later message, because it could not tell whether it arrived. The conversation looks alive but takes nothing.

There was already a rule for this. The server notices such a conversation and asks for a restart. But before any restart Instar checks whether work is running, so that it never interrupts something. Part of that check looks for helper tasks, and for that it needs the conversation number. Without the number it says "I cannot tell", which counts as busy. So the rule asked, and was refused, every time. On 22 December 2026 this happened three times on one machine.

Now this rule is known to the check by name. For it, and only for it, a clearly idle window is enough, as long as a second look still finds the same conversation without a number. If the window is working, if it cannot be read, or if the number has arrived in the meantime, nothing is stopped.

A missing number is not proof that nothing ever happened: a broken report can look the same. That is why a working window is still protected, and why the rule restarts one conversation at most three times.

What this does not do: it does not change other restarts, and it does not explain why the first message was not sent. To undo it, revert the change.
