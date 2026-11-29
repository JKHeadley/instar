# Claude accounts used in reset order — plain overview

## What this change is

Instar can run sessions on several Claude subscription accounts. Each account has a weekly allowance that resets at its own time, and any room left at the reset is lost. Until now, Instar chose a Claude account by a score that mixed how much room an account had with how soon it reset. In practice an account with plenty of room that reset in six days often won over an account that reset tomorrow and still had room left. The room on the account resetting tomorrow then expired unused.

Codex accounts already avoided this: among usable Codex accounts, the one resetting soonest is always chosen first. This change applies the same rule to Claude accounts.

## What already exists

- The rule for Codex accounts (`compareCodexWeeklyReset`), added earlier for the same reason.
- The checks that decide whether an account can be used at all: the soft threshold (about 90% used), the 5-hour limit, the Fable allowance, being signed in, and having a fresh reading. These are unchanged and still run first.

## What is new

- The reset-order comparison now works for any accounts of the same kind, Claude or Codex. Claude and Codex accounts are never compared with each other.
- It is used on every path that starts or moves a Claude session: the default start path (which used to pick the least-used account), the pinned and window-aware paths, and the automatic move when an account fills up. The reviewer login follows the default start path.
- Fable sessions keep their old order. Their limit is the separate Fable allowance, so they still rank by a score that weighs Fable room, and when every Fable allowance is nearly full they go to the account with the most Fable room.
- One known trade-off: an account can be chosen while its 5-hour window is fairly full, as long as it is under the limit, because its weekly window resets first. If it then hits the 5-hour limit, the existing automatic move takes the session elsewhere.

## Safeguards

- Nothing that was unusable becomes usable. The change only reorders accounts that already passed every check.
- An account whose reset date is unknown ranks after accounts with a known reset, so a missing reading never looks urgent.
- Undoing it is a revert of one small change. No stored data changes.

## What the reader needs to decide

Nothing. The operator asked for this behaviour on 2026-11-29: on the Accounts page sorted by soonest weekly reset, the accounts at the top should run out first.
