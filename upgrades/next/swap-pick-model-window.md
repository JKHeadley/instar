<!-- bump: patch -->
## What Changed
When a session runs out of room on its account and is moved to another one, the move now looks at the window for the model the session runs. A Fable session is no longer moved onto an account whose Fable window is at or over the soft threshold while another account still has Fable room. The model comes from the session's own record. Before, the automatic choice read only the weekly figure and the soonest reset, so it could pick an account with weekly room but a full Fable window, where the session stopped again on its first call. When no account has Fable room, the choice is the same as before (it never comes back empty). The wall-rescue notice that says a session is being moved uses the same rule.

## What to Tell Your User
When one of my sessions that uses the Fable model runs out of room, I now move it to an account that still has Fable room, instead of one where it would stop again straight away. Nothing changes for you.

## Summary of New Capabilities
No new capability. The existing automatic swap reads the session's model.

## Evidence
2026-12-12 01:34 PT: an exhausted-account swap moved a Fable session onto an account at weekly 83% and Fable 100%; a manual exact-target swap then moved it to an account with Fable room. New unit tests cover the skip, the unchanged pick for other or unknown models, the no-room fallback, an unread Fable window, and the scheduler reading the session model.
