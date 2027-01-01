# A new Codex session gets the model it was started for

Your agent can work with Codex. Codex has several models, and the newest ones need a recent version of the Codex program. So before a session starts, the server asks the program which version it is. If the program is too old, the session gets an older model that works everywhere.

The program answers in a moment, and the question may take two seconds. But sometimes the server itself stands still for a few seconds, for example shortly after it was restarted. When it went on, it looked at the clock first and at the answer second. The two seconds were over, so the answer was thrown away although it was there. The version counted as unknown, and the new session got an older model. Nothing was wrong with the program.

Three things are different now. The server reads an answer that is already there before it calls the time over. If a question fails, the last answer from the same program stays valid, and the server asks again a minute later when it needs to know. And a session start asks a second time before it settles for an older model.

A program that is really too old still gets the older model. A program that never answers still ends the question, after four and a half seconds at most for a session start.

One case stays open. Some installations start Codex through a small script that never changes. If the program behind it is replaced and the next question fails, the old version can be believed until a question succeeds.