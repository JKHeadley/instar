## What Changed

Claude accounts are now chosen in weekly reset order, the way Codex accounts already were. When a session starts, is restarted or is moved to another account, the usable Claude account whose weekly allowance resets soonest is chosen first. This covers the default start path (which used to pick the least-used account), the pinned and window-aware paths (which used to weigh spare room against time to reset), and reactive swaps. The Claude reviewer login follows the default start path, so it changes too. Before this, an account with lots of room and a reset days away could beat one resetting tomorrow with room still unused, and that room was then lost at the reset.

Which accounts can be used has not changed: an account over the soft threshold, at its 5-hour limit, signed out or walled is still skipped, and each path keeps its own freshness rule. Two cases keep their old order. On the window-aware path, a session on the Fable model still ranks by its score, which weighs Fable room, because the Fable window is the limit it will hit (the plain paths never knew the session's model and now use reset order for every launch). A Fable session that finds no account with Fable room is still placed by Fable room. Codex and Claude accounts are never compared with each other.

## What to Tell Your User

Your Claude accounts now get used up in the order their weekly allowance resets. On the Accounts page sorted by soonest weekly reset, the accounts at the top should be the most used, stepping down to the least used at the bottom. Room on an account that resets soon is no longer left to expire while a later account is used instead.

## Summary of New Capabilities

Claude account placement fills the soonest-resetting usable account first, so accounts run out in reset order and expiring weekly room is not wasted.

## Evidence

The operator's Accounts page on 2026-11-29 (sorted by soonest weekly reset) showed Adriana, resetting first, at 74% with no sessions and Luna at 60%, while sessions sat on accounts resetting four to six days later (SageMind Echo 21%, SageMind Dawn 31%). The unit tests added in tests/unit/window-aware-choice.test.ts cover both selection paths ranking the soonest reset first, eligibility still excluding an account over the threshold or at its 5-hour limit, an unknown reset ranking last, and Codex and Claude never being compared.
