# Codex sessions keep their conversation on an account move

Instar runs conversations under several subscription accounts and can move a running one to another account. It stops the session and starts it again under the new account.

For a Codex session this lost the conversation every time. Codex keeps each conversation in a file inside the account's own folder. Instar noted the conversation under the wrong program, so it never looked for that file when the session started again. The session came back empty, and the log still said the conversation was preserved.

Now Instar does this:

- Before it stops the session, it copies the conversation file to the new account and writes down which conversation it is.
- If the copy fails, nothing is stopped and the answer says why. This holds for a move someone starts by hand and for one made only to spread the load.
- After the stop it waits up to about three seconds for the last lines Codex writes, and copies those too. If they never settle, the session continues from the first copy and the log says that the last lines are missing.
- It says that the conversation resumed only when the new session names the same conversation.

When an account has run out of room, the session is still moved, because staying would leave it stuck. If its conversation could not come along, the result says so.
