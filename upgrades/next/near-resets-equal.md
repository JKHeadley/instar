# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

When two eligible subscription accounts had reset times only a few minutes apart, the scheduler always chose the earlier timestamp, even when that account was nearly full and the other had much more room. Reset times within one hour of the earliest eligible reset are now treated as one group. The account with the most room wins inside that group. Resets farther away keep their strict order.

## What to Tell Your User

New work is spread more sensibly when quota resets are nearly simultaneous. An account with more room can be chosen when its reset is only shortly after the first one. Explicit account pins, existing sessions and account history are unchanged.

## Summary of New Capabilities

Account placement now handles near-simultaneous reset windows consistently across new sessions, internal Codex calls and wall-rescue placement.

## Evidence

On 22 December 2026, seven conversations started on one Codex account at 91 percent while two accounts due within about six minutes stood at about 50 percent. They were moved by hand. On the old code, exactly five new cases of 70 failed. With the change, 768 of 769 cases in 45 files passed, with one older date test then corrected. The regression covers direct selection, Codex spawn placement, internal calls and repeated starts without a new reading.
