<!-- bump: patch -->
## What Changed

Needs-you adapter (c), with the owner-admission gate switched on (`needsYou.ownerAdmission.enabled`, off by default). When a subscription sign-in repair stops because only the owner's phone can approve the sign-in (episode state `waiting-operator-only`, failure class `phone-confirmation`), `in-place-v2` clients get that row as fixed instructions (template `subscription-signin-phone`) with the account and machine named, so the owner can match the prompt on their phone. If two or more such sign-ins wait at once, every one stays exactly as today, because the prompts could not be told apart. A repair the agent is running by itself is left out of the list as the agent's own work. Every other sign-in situation stays exactly as today, with its link. The row is matched to its repair episode by the episode's id and re-checked on every read, so it disappears once the sign-in finishes. The dashboard's Needs-you strip shows the account and machine under the reason.

## What to Tell Your User

Nothing changes unless the Needs-you cleanup is switched on. When it is, a sign-in that only your phone can approve shows in your Needs-you list as "Approve the sign-in on your phone", with which account and which machine, and clears by itself once you approve it.

## Summary of New Capabilities

- The Needs-you list names the account and machine of a sign-in waiting for approval on the owner's phone, as fixed steps (in-place clients and the dashboard).

## Evidence

`tests/unit/needs-adapter-c.test.ts` (17 tests): admission in the appendix shape through the real console models and composer; automatic repair hidden; other failure classes and states kept as today; two concurrent episodes both kept as today; row-to-episode by id with every unknown kept as today; the live record retiring a resolved row and keeping a failed one as today; every serve re-reading the relogin record; schema 1 unchanged against the gate-off answer.
