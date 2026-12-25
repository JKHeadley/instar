# A session is asked for its login only when a login is missing

## What Changed

Two watchers look for sessions that run on an account whose login is gone. For that they asked tmux for the login folder of every running session, one watcher every thirty seconds and the other every three minutes. Each question starts a program and holds up the server. When all accounts are signed in, there is nothing to compare the answers with. Both now look at the accounts first and ask the sessions only when a login is missing.

## What to Tell Your User

I answer a little more evenly when many of my sessions are open. If one of my logins is lost, I still find the sessions that depend on it.

## Summary of New Capabilities

None. The same watchers without questions whose answers nobody uses.

## Evidence

On 24 December 2026 one machine asked for these folders 322 times in five minutes with a blocking call, 1.5 seconds in which the server did nothing else. About 240 of them fit the first watcher: 24 sessions, ten rounds.
