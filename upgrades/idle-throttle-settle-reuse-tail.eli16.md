# Idle throttle settle gate: stop the extra terminal read (plain-English overview)

## What this is about

Every agent session runs inside a terminal that instar watches. Every few seconds a monitor looks at each session's screen. When a session is sitting idle at its prompt, one of the checks, the "idle throttle settle gate", asks: did this session stop because the AI provider said "you're sending too many requests, slow down"? If so, and the screen has stayed the same long enough to show the session really stopped there, it hands the session to the part of instar that waits and then nudges it to carry on.

## What was wrong

The monitor already reads the bottom 80 lines of the screen at the start of each check. The settle gate then went back and read the bottom 45 lines again, a second request to the terminal system. Most of the time that is harmless. But when the terminal system is busy (many sessions, a slow moment on the machine), instar deliberately refuses or times out extra requests so it never piles up work. The settle gate's second read was one of the requests that got refused, and each time the gate wrote down "I could not read the screen".

Because the gate writes nothing at all when things are normal, those failure notes were the only notes it ever wrote. The feature-maturity review saw "100% errors" against an allowed 5% and correctly flagged it for repair.

## What changes

The gate now uses the 80 lines the monitor already read. Those 80 lines always contain the part the gate actually looks at, so for the same screen it decides exactly as before. There is simply no second request left to fail. A side benefit: one fewer request to the terminal system for every idle session on every check.

Two differences, for completeness. First, the gate now looks at the screen a little earlier in each check: usually thousandths of a second, but up to a few seconds when the machine is busy. Because the screen must stay unchanged for 20 seconds, this only matters in one rare case: if the session starts working again in that gap on the exact check that reaches 20 seconds, it can be handed over once by mistake. The cost would be one unnecessary "slowed down" notice and a later "carry on" nudge. We accept that, because the extra read was itself adding to the slowdowns. Second, a busy terminal system now has one read that can interrupt a genuine pause while it settles, instead of two, so genuine hand-offs happen more reliably.

The gate can no longer be left without a screen to read: if the monitor's own read fails, the session is not treated as idle, so the gate never runs. Its "could not read the screen" note stays only as a safety check, and if it ever appears it now says why ("no screen was passed in") instead of a bare "failed".

## What stays the same

- The decision rules are untouched: a "slow down" message has to be on screen and the screen has to stay unchanged for 20 seconds before anything is handed over.
- The feature stays on for development agents and off on everyone else's agents.
- Nothing new can block, kill or restart a session. The change removes false failure notes and makes genuine hand-offs more reliable, with the one rare mistaken hand-off described above.

## Safeguards

- A test checks that reading 80 lines and reading 45 lines give the same decision and the same "has the screen changed" fingerprint, checks the answer is the expected one, and covers the exact edge of the part the gate looks at as well as an old "slow down" line sitting too far up to count.
- Tests check each path: waiting, handing over, a message that clears before settling (never handed over), a calm screen (writes nothing), and no screen (one failure note that says why).
- A test reads the monitor code and fails if the gate goes back to making its own terminal read.

## What you need to decide

Nothing. This is a small repair inside an approved, flag-gated feature, and undoing it is a single revert.
