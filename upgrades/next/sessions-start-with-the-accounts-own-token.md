# New sessions of a named Claude account can start with its own long-lived token

## What Changed

With the entry, a new session of the account works also when the stored sign-in has ended. A session that stands at the sign-in page is judged by the token it started with.

## What to Tell Your User

A Claude account can now keep working with a long-lived token when its normal sign-in has ended.

## Summary of New Capabilities

New Claude sessions of an account that is named for it in the setup start with the long-lived token of this account.

## Evidence

To be looked at after the installation, one account first: a new session of it works, its record names the own token, and its use counts for the right account. Then the others. All three starts are read at the call of the terminal program, with the final environment and the record: the own token; the next account without one, with nothing carried over; and a token that is missing, refused or cannot be looked up, under both kinds of configured key. There only the stored sign-in of the account is left. The real poller shows when an account may be used: a token that never answered proves nothing. The real check of a configured key leaves these sessions alone.
