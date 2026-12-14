<!-- bump: patch -->
## What Changed

`POST /sessions/spawn` accepts an optional `accountId`. The session then starts on exactly that subscription account, through the same account pin the sign-in repair already uses. An account that is unknown, not signed in as itself, or of another framework is refused with a plain code, and nothing starts. A spawn that names an account runs on this machine. Requests without the field behave exactly as before.

## What to Tell Your User

- **Helpers start on the account I choose**: "When I start a helper, I can now choose which subscription it runs on. That keeps helpers off accounts that are nearly used up for the week."

## Summary of New Capabilities

| Capability | How to Use |
|-----------|-----------|
| Start a helper on a named account | `POST /sessions/spawn` with `"accountId":"<pool account id>"` |

## Evidence

On 13 Dec 2026 two helpers were placed on an account at 71-72% of its week and had to be stopped before doing any work, because the spawn route took no account. Unit and route tests cover the pinned launch and each refusal.
