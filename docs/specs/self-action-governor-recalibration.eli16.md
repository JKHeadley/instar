# Self-Action Governor Recalibration — Plain-English Overview

> The one-line version: the safety check that counts an agent's own automatic actions was calling most normal actions "too many" because of four counting mistakes; this fixes the counting so it only flags real floods, and it stays in watch-only mode until a week of clean numbers proves it.

## The problem in one breath

Instar agents take some actions on their own: closing old idle sessions, switching a conversation to a different subscription account when one runs low, retrying repairs. Years of incidents taught us that a loop like that can run away (one bug asked to close the same session 17,503 times in a day). The self-action governor is the guard that counts these actions and says "that is too many" when a loop runs away. Today it only watches and records what it would have refused; it does not stop anything yet. Its own quality bar says it should wrongly object to at most 1 in 100 actions before anyone trusts it to actually stop things. On the main machine it objected to 244 of 399 actions over two weeks, which is 61 in 100.

## What already exists

- **The governor** — counts each kind of automatic action per hour (or per day) and per target, compares against a limit, and records "would refuse" when a limit is passed. Every kind is in watch-only mode on every machine.
- **Each action's own brakes** — the session closer waits 10 minutes before asking again about a session it was told to keep; the account switcher has its own anti-thrash rules; the repair executor caps itself at 6 starts a day. These are untouched.
- **The maturation ladder** — a dashboard of every feature's quality numbers, read from an evidence log. The governor's "would refuse" rate is one of those numbers.

## What this adds

The biggest change: the governor's count no longer gets stuck after a server restart. It used to save its hourly count as one number, add that number on top of the live count after every restart, and never let it age out while new actions kept arriving; an unclean shutdown made it grow. Some kinds of action showed counts near 1,000 when they had happened zero or one time. Now the governor saves the count hour-slice by hour-slice and lets each slice expire on time, so counts from before a restart drop off exactly when they would have without the restart.

Secondary changes:

- **Watch-only mode now predicts the real thing.** When the governor said "would refuse" it still counted that action toward the limit, so one busy moment made every later action look over the limit too. When the guard is really switched on, a refused action never runs and never counts. Watch-only now counts the same way, so its "would refuse" numbers are what the real guard would do.
- **A single target's count starts over each window.** The per-session (or per-account) count used to keep building for as long as the target kept being asked at least once an hour, so a session the system kept for a whole day crossed any per-session limit in the end. Now each target's count starts over one window after its first counted action, which is what the limit table always said ("so many per hour"). For the session closer and every daily limit this changes nothing in practice. It is slightly looser for two checks whose window is shorter than an hour, the crash-loop restarter (30 minutes) and the account switcher (45 minutes); their overall limits for all targets together still apply. A flood on one target is still held to the limit each window.
- **The session-closer limit fits its normal pace.** A session the system has decided to keep is asked about again every 10 minutes: 6 times an hour, and up to 8 when a restart resets the 10-minute timer. The limit was 5 an hour per session. It is now 12, still 60 times below the runaway pattern (one ask every 5 seconds, 720 an hour).
- **Every "would refuse" record now says which limit it hit**, so the next review can sort them without guessing.
- **The quality bar reads the last 7 days instead of 30.** The evidence log only keeps about two weeks, so a 30-day reading was always marked incomplete and hidden.

## The safeguards

- Nothing is switched from watch-only to blocking. Turning any kind of action to blocking stays a separate, per-kind decision.
- Every runaway pattern we have seen live is still flagged: the 720-an-hour session-close flood (all but 12 flagged) and the account-switch thrash of 20 November (one switch every 3 minutes for over an hour).
- A restart still never hands a runaway loop a fresh budget: counts carry over a restart, and a crash loop still adds up.
- Tests feed realistic normal and runaway patterns for each kind and check both sides of every limit.

## What the reader needs to decide

Nothing. This is a correction inside an approved, watch-only guard, made by the agent. The measurement that matters comes after it ships: the "would refuse" rate on the ladder should read under 1% once the old records age out of the 7-day window.
