# The reason why a Codex program stopped is kept and recognised

Instar starts programs such as Codex in a terminal window of their own. When such a program breaks off with an error, its last line usually says why. Instar keeps the window for a moment, reads that line and writes the reason down. If Codex stopped because of a limit, the owner gets a short notice.

Two things could go wrong on the way.

First, the last line could get lost. The terminal program that holds the windows, tmux, can close a window before it has read what was written last. On a busy Linux machine that happened in 26 of 800 endings. The session was then stored as failed, but nobody could say why. tmux reads to the end when somebody else is listening to the window as well. So Instar now adds a listener that throws everything away. With it, none of 800 last lines was lost.

Second, Instar knew only one of the two sentences with which Codex reports a limit. It knew the refused request, but not the sentence for a used-up account. That sentence is now known too, in exactly the form in which Codex prints it. We let the real Codex program end at such a limit to be sure.

What changes for the owner: the notice about a stopped Codex session now also comes when the account itself is used up, and it no longer names a cause that may not be right. This is rare. In the seven days before the change no Codex session on our machines was seen to end with an error. Planned work is held back before the limit is reached.

What it costs: one very small sleeping program for each session.
