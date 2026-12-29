# Claude Code gets no yes from the words on its screen, and a standing question is written down from start to end

Your agent works in the window of a program, for example Claude Code. Sometimes that program stops and asks whether it may take a step.

Instar had a part that could answer yes there by itself. It looked for two known sentences on the screen. But those sentences do not say what would be allowed. On the machine we looked at, it had never pressed a key. Now it is gone for Claude Code. The question gets a no with a request to explain, from a small program that Claude Code itself asks.

The part that looks at the screen stays. It writes when a question began and when it was gone, with the seconds. If a job ends while it stands at a question, its next run is told, so that it does not take the same step again.

For Grok it is different. The owner decided that such a menu is answered with "yes, this one time". That stays as a rule, but in a running server the menus of Grok do not reach this part yet, before this change and after it. It is added together with a check for questions about deleting. Every automatic answer now writes down the choices, which one was taken and why, so that somebody can judge the case again.

To undo the change, revert it.
