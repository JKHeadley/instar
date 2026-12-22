# The server can use its own GitHub program

Instar's server talks to GitHub with a small command line program called `gh`. It uses it to read test results and to land changes that have passed.

On 21 and 22 December 2026 the network line of one machine was bad. The same read that took about one second over another machine's line took nine to twelve seconds here, or failed. Passed changes had to wait, because the server could not read what it needed in order to land them.

A small script that sends these reads over the better line already existed. The server could not use it. It always looked for `gh` in two fixed places first, so a script anywhere else was never found.

Now the server looks in one more place first: the folder `.instar/gh-program` in the home folder of the computer's user, in a part named after the agent. If there is a runnable file called `gh` there, the server uses that. The folder lies outside the project on purpose, so a project cannot bring its own program, and other agents on the same computer are not affected. If there is no such file, everything works as before. On almost every machine there is none, so nothing changes there.

The server remembers which program it found for five minutes. A new file is therefore picked up within five minutes, without a restart.

What this does not do: it does not contain the script, it does not know anything about network lines, and it does not change who may land a change or which checks must pass. Downloads that git makes by itself still use the normal line.

To undo it, revert the change. A script placed there should be switched off by its own switch, not by deleting it, because the server may still look for it for up to five minutes.
