# A form closes only itself, and a stopped server can go back one version

**Change class:** correction — corrects: observed: in trials on 25 December 2026 a form that closes itself after its answer closed another form opened in the meantime, and what was typed there was gone; when a new version did not come up at all, nothing could put the version before back, because only a running server can roll back; between 26 November and 2 December 2026 four plain requests for another model were each answered with a request to confirm — surface: the forms on eight dashboard pages and the command line, for going back one version and the instructions of agents

These three small changes share no file and are tested together.

Many forms in the dashboard close themselves a moment after their answer. If another form had been opened by then, that one was closed instead, and the text in it was gone. Now a form closes only itself, so the next one can be opened at once and nothing that is typed is taken away.

Until now only a running server could go back to the version it ran before. If a new version did not come up, the program that could undo the update was the one that did not start. The new command does the same rollback from outside, with the server stopped. It uses only the copy kept on the machine and says why when it refuses. Nothing runs it by itself.

A person can tell an agent which model to use in a conversation. Until now the agent asked for a yes to what had just been said, because its instructions told it to. Now the message is the confirmation. The agent still asks when something is missing, when the request is about another conversation, or when it comes from somebody else.

To undo all three, revert the change.

## A form in the dashboard closes only itself

Many forms in the dashboard close themselves a moment after they have said "Saved" or "Cancelled". That is meant kindly: you do not have to tidy up.

But the form did not look whether it was still there. It is like a waiter who promised to clear your plate in a minute. You have already carried it back yourself and started the next course, and then the waiter takes that one. In the dashboard, the next form was closed and the text in it was gone. On Sessions the page also jumped back to the list. This was shown in trials on 25 December 2026 for 28 of the 29 places. No report of a person about it is known.

Now a form closes only itself. If you have closed it already, nothing happens to the one you are working in. The page behind it is still brought up to date.

Nothing else changes: the forms say the same and close after the same time.

To undo the change, revert it.

## Going back to the previous version also works with the server stopped

When I install a new version of myself, the old one stays on the disk beside it. As long as I am running, I can be told to go back to it. But what if the new version is so broken that I do not come up at all? Then there was nobody left who could do it.

Now there is a command for that: `instar server rollback`. It is run while I am stopped. It looks at the version that is installed and at the copy beside it, checks that the copy really works, and swaps the two. Then the old version can be started again.

It is careful in the same way as my own rollback. If I had messages on their way, both versions must treat them the same, or it refuses. It never fetches anything from the internet, because a fresh download would not have been checked against the installed version. And it refuses if something still listens where I would answer, because then I can probably do it myself.

There is one shortcut. When I run, a few guards are asked before I go back, and they need information that only a running server has. Those guards only care about quite old versions. So the command simply refuses to go that far back. A test asks the real guards and makes sure this stays true; if somebody adds a new guard, the test fails until that person has thought about this command.

What it does not do: it does not stop me and it does not start me. Whoever runs it does that. And since the command is part of the new version, it cannot help if that version is so broken that not even its commands start.

## A plain request for another model is carried out without a second question

A person can tell an agent which model to use in a conversation. Until now the agent answered with something like "Shall I switch to that model? Please say yes." The person had just said it, so the question gave nothing and cost time. Twice the "yes" was not even recognised. Once the change came only after 98 minutes, partly for that reason.

The agent did this because its written instructions told it to. The instructions are now different. If the person who runs the conversation asks plainly, the agent makes the change and says when the new model is really working.

It still asks when something is unclear, for example when no model was named, or when the person was only thinking aloud. It also still asks for a yes when the request is about another conversation or comes from somebody else.

Agents that are already installed get the new instructions with the next update. If somebody has rewritten one of these sentences by hand, that sentence is left alone.

One thing is less exact than before: the change record names the agent as the writer, not the person who asked. Who asked can be read in the conversation.
