# The weekly level of a Claude account can also be read with its own long-lived token

## What Changed

Nothing changes for an agent without entries. With an entry, the log shows a second reading of the same account, made with its own token.

## What to Tell Your User

Your agent can now also read how full a Claude account is with a long-lived token, if you name the account in its setup.

## Summary of New Capabilities

For a Claude account that is named in the setup of a machine, the agent reads the weekly level also with the long-lived token of this account.

## Evidence

For one day both levels of each named account are compared in the log, reading by reading. They must agree to one point, apart from what was used between the two calls. Only after that may sessions start with the token. A stand-in for Claude Code runs as a real process and writes down what it was given. Two accounts at the same time each get only their own token; the paid key, the general token and the stored sign-in folder are not there; an account without an entry starts nothing afterwards; no token stands in an argument or in the log. A second case runs the real poller: with a dead sign-in and a good token the level is kept and the account stays marked as signed out.
