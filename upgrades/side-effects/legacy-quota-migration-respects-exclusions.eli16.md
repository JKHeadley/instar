# The Older Quota Migration Skips Accounts You Set Aside

**Change class:** correction — corrects: observed: the older quota migration chose its target by email and never read the operator's record of accounts set aside, a gap recorded in the design of #4889 and shown with a fixture that switched to a set-aside login — surface: when quota runs high the automatic migration no longer switches this machine to a login the operator set aside; a switch a person asks for by command is unchanged

## What this is

An operator can set a subscription account aside, for example because a person uses it too. Instar's automatic choices then leave it alone. One older part did not know about this. When usage runs high, it can switch the whole machine to another Claude login, and it could pick the one that was set aside.

## What changes

- The older part now skips logins that are set aside. It compares the provider and the email, because it does not know the account ids.
- It checks three times: when it chooses, just before it switches, and just before it writes the new login.
- If an account is set aside during a switch, the switch is cancelled and the stopped jobs start again.
- If every other login is set aside, the usage protection still works: a pause at 90 percent and a stop at 95 percent.
- If a set-aside account cannot be matched to a login, automatic switches wait, and the log says so once.
- A switch that a person asks for by command works as before.

## Known limits

The record belongs to one machine. An account set aside on one machine is not set aside on another; that work stays open. It has not been run with real logins.

## How to undo it

Revert the change. There is no setting or saved state to repair.

## Seen before

- **Searched:** merged and open pull requests for `SessionMigrator` and `AccountSwitcher`, and the design of the placement exclusions.
- **Found:** 2026-12-21, #4889 (automatic account choice skips accounts set aside; its known gap 3 (b) names this path as the next change), 2026-09-24, #2069 (the scheduler pause is released when quota recovers), 2026-06-13, #1126 (credential writes go through one funnel), 2026-06-06, #944 (the quota collector runs without Telegram).
- **Differs:** #4889 covers every chooser that uses pool ids. This path knows only emails, so it needs a match by provider and email. The pause at 90 percent and the stop at 95 percent stay as they were.
