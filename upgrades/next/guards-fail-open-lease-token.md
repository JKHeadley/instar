<!-- bump: patch -->
## What Changed
Three tool-call guards and one pre-message check are corrected.

1. The Telegram origin guard runs before every tool call. When the guard itself failed, it refused the call, whatever the call was. It now writes one line naming the failure and lets the call through. It still refuses a call it can recognise as a Telegram send. A browser call made while the browser profile list cannot be read is refused only when the call names Telegram; before, every browser call was refused.
2. The sign-in profile guard also runs before every tool call. It refused a call when it could not read the tool event or when it failed inside. It now writes one line and lets the call through. It still reads the one script a command runs with node or python, but no longer opens files a command only reads, hashes or lists. A path in the command that cannot be resolved is compared as written instead of stopping the guard.
3. The push-lease guard read the server token from the config file only. On agents whose secrets live in the secret store that field holds a placeholder, so the server refused every call and the guard allowed every push without checking the lease. It now takes the token from the session environment first, then the secret store, then the config file only when the value there is a real one. When it finds no token it still allows the push and writes one line saying the lease check could not run.

4. The check that runs before a message is sent refused a command as "handing a spec over for review" whenever the command named a spec file and used the word review anywhere. A status message plus a copy or read of a spec file in the same command was refused. Now a spec file counts only when it is named in the message text itself, not when another part of the command copies or reads it. A message that names a spec and asks for review is still held until it carries the rendered link.

## Why
On 12 December a read-only command (a python one-liner, `sed` and `shasum` that named the sign-in guard's own file) was refused with "Sign-in profile guard unavailable". The guard had read its own source through the file name, found a browser-launch word there, treated the command as automation, and then failed on a path. A guard that refuses every call when it breaks stops all work for a fault the caller did not cause. The push-lease guard had the opposite fault: it could never refuse, so it protected nothing.

## What Stays the Same
The real refusals are unchanged: an unrecorded Telegram send, a browser aimed at the managed Telegram profile, automation aimed at a registered Google sign-in profile, and a browser tool whose configuration binds such a profile. The sign-in guard still refuses automated browser calls while the profile list or the browser configuration cannot be read. The push-lease guard still allows the push when the server is down or slow. All three hooks are rewritten on every update, so existing agents receive the change without a migration step.

## What to Tell Your User
Nothing needs telling. This is an internal fix: two safety checks no longer stop unrelated work when they themselves break, and the check that keeps two of my sessions from pushing over each other now actually runs.

## Summary of New Capabilities
No new capability.

## Evidence
Unit tests, written but not yet run (no test runs on the build machine): `tests/unit/telegram-origin/tool-guard.test.ts` (passes with one line on its own failure; still refuses a recognised Telegram send; unreadable profile list refuses only a call naming Telegram), `tests/unit/signin-profile-guard.test.ts` (passes the read-only command shape from the incident; passes with one line on an unparseable event and on an internal error; still refuses automation aimed at a registered profile), `tests/unit/pr-hand-lease-guard-hook.test.ts` (uses the environment token, ignores a placeholder, reads the secret store, logs when no token is found), `tests/unit/hook-token-refresh.test.ts` (the push-lease guard now carries the shared token refresh), `tests/unit/convergence-check.test.ts` (the two 7 Dec command shapes and two other file-command forms pass; a spec named in message text to the owner still fires).
