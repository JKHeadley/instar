# Reply scripts survive a password change — Plain-English Overview

> The one-line version: if the password an agent session uses to send messages has been changed, or was never there, the reply script quietly gets the current one from the agent's locked store and tries once more, but only when it is certain the first attempt sent nothing.

## The problem in one breath

Every agent runs a small local server. When an agent replies to a person on Telegram, Slack, WhatsApp or iMessage, a small script hands the message to that server and proves who it is with a secret password (the "auth token"). Each session is given a copy of the password when it starts. When the password is changed, sessions that were already running keep the old copy, and every reply they try is refused. That happened on one of our machines on 18 December 2026. Sessions that started before the change could not answer anyone.

## What already exists

- **The session's own copy of the password.** It is handed to every session at start-up, and the scripts use it first. It is fast, but it goes out of date when the password changes.
- **The agent's settings file.** It used to hold the password too. Since an earlier security change moved passwords out of plain files, it holds only a marker that says "the real value is in the store". The scripts already ignore that marker.
- **The locked store (the "vault") and its reader.** The vault is an encrypted store on the same machine that always holds the current password. A small reader program can hand the value to another program over a private channel, so it is never printed or shown in a process list. The scripts do not use it today.
- **The server's refusals.** The server answers a wrong password with one specific refusal ("Invalid auth token"). That check runs before the message is looked at, so nothing is sent. The server also has other refusals for different cases: a dashboard login that expired, a key that is only allowed to do narrow things, or a request that is not allowed for this session.

## What this adds

Each of the five reply scripts (including the Instar app's) learns one new step. If it has no real password, or the server gives exactly the "Invalid auth token" refusal, the script reads the current password from the vault through the private channel. It then sends the same message once more, with the same delivery number, so the server can still recognise a repeat. It never tries a third time.

## The safeguards

- **No double messages.** The retry happens only after the one refusal that proves nothing was sent. A timeout, a dropped connection, a server error or a reply the script cannot read is left alone, exactly as today, because in those cases the message may already have gone out.
- **No widening of narrow keys.** Some sessions carry a key that is deliberately limited, such as a dashboard login or a project app's key. If that key is refused, the script does not swap in the agent's full password. A refusal for a narrow key stays a refusal.
- **Only the agent's own server, only the agent's own sessions.** The password is fetched only when the message is going to this agent's own server, and never for a session that serves a specific person or a shared place: those carry a narrower pass on purpose.
- **Sessions started without a password stay without one.** A few kinds of session, such as the one that works through incoming bug reports, are started with the password removed on purpose. They carry a marker, and the script never fetches the password for them.
- **The password never shows.** It travels only on the private channel and inside the request header, never in a command line, on screen or in a log. Three of the four scripts used to put it on the command line. They now pass it the same private way the Telegram script already does. The tests search all captured output, and every command line the script runs, for the test password.
- **Existing agents get it.** The update step that already replaces these scripts on every agent is told to recognise the new version, so agents that are already installed get the fix and not only new ones.

## What the reader needs to decide

Nothing beyond the usual approval of the change. It is a correction to existing behaviour. It reaches no new data and changes no permissions, and undoing it takes one revert.
