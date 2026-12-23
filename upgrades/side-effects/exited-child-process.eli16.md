# A program that has already ended no longer counts as work

Before Instar restarts a conversation or moves it to another account, it checks whether that conversation is busy. One part of the check looks at the programs running under it. If one of them is not on a short list of known helpers, Instar takes it for work in progress and leaves the conversation alone.

Sometimes a program ends, but the program that started it never takes note of that. The computer then keeps a leftover entry in its list of programs. Nothing runs behind that entry. It uses no time, and it cannot do or lose anything. It stays until the program that started it ends too.

Instar took such an entry for work. On 22 December 2026 this happened on a Windows computer. Codex had started a PowerShell program that ended soon after, and the entry stayed. The conversation had never started properly, and Instar has a rule that restarts such conversations by itself. The restart was refused, because the conversation looked busy. It would have looked busy for as long as Codex kept running, so waiting would not have helped.

Now Instar knows this kind of entry and does not count it. A program that is really running still counts, also when it has the same name. If a command runs beside such an entry, the conversation is still busy.

The same list is used in a few other places, for example when Instar closes conversations that have been quiet for a long time. There too, a leftover entry no longer keeps a conversation open.

To undo the change, revert it. Nothing is stored.
