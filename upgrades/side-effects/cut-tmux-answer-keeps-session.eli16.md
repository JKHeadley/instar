# An answer that tmux cut short no longer ends a live session

The server runs its sessions inside a program called tmux. To find out whether a session is still alive, it asks tmux five things at once, among them which program is running, how it was started, and whether the window is dead.

Since version 3.8, tmux gives itself a tenth of a second for such an answer. If the machine is busy and the time runs out, it leaves the rest empty and still reports success. The server did not know that. It saw a shell without a start command, which is exactly what a shell looks like that was left behind after its program ended. So a live session that runs a script could count as dead for a moment, and what it asked for was refused.

Now the server looks at one more thing. A whole answer always says whether the window is dead. If the start command and that field are both empty, the answer was cut, and the session stays alive. A shell that was really left behind is still cleaned up, because its answer is whole.

This was found when a check of a pull request failed on 25 December 2026. Measured on a busy machine, 3 of 31,400 answers were cut. Sessions that run claude or node directly were never affected.
