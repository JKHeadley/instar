# One bad request can no longer stop the server: the plain-English version

## What this change is

Each of Echo's computers runs a server that answers requests from sessions, the phone app and the other computers. Most of the code that answers a request is written as "async" code, which can pause while it waits for something. The web framework the server uses is an older version that only notices a mistake in that code if it happens right away. If the mistake happens in async code, nobody catches it, and the server's safety rule says that an error nobody caught might mean something is badly wrong, so the whole server stops and restarts.

On 29 November at 9:11 in the morning that is exactly what happened on the Mac Studio. A request to start a session arrived without its contents, the code tried to read a name from that missing contents, and the whole server went down for about three minutes.

## What already exists

The server already has a proper error handler that answers "something went wrong" (500) without leaking internal details, and keeps running. Mistakes in ordinary code already go there. The restart rule for truly unexpected errors also stays.

## What is new

One small piece, installed when the server starts, makes the framework also send mistakes from async code to that same error handler. It is the behavior the newer version of the framework has built in. The session-start request also now checks that it actually received its contents and answers a clear "bad request" (400) if not.

## The safeguards

- Nothing that works today answers differently.
- The caller gets a plain 500 with no internal details.
- Errors outside a request still follow the existing restart rule.
- Tests show the crash path failing without the fix and passing with it.

## What needs deciding

Nothing from a person. The Chief of Staff asked for this as a small fix to ship today.
