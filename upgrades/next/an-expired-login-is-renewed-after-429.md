# An expired login is renewed even when the provider answers "too many requests"

## What Changed

If the login of an account had expired, your agent could lose sight of how much of that account was used, for a day or longer. It now renews the login by itself.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the machine concerned it was read, before any renewal, that the stored expiry was in the past; a healthy account beside it gave the opposite answer. One ordinary call then renewed the login, and five minutes later the usage reading was back by itself. So an expired login was the cause, and one renewal cures it. Tests with the real reading of the stored login and the real saving of the accounts: the attempt is saved before the renewal; a second 429 leads to no second renewal, also not after a restart; a new expiry may be renewed again; two readings at the same time renew once; a valid or unknown expiry changes nothing; if the attempt cannot be saved, nothing is renewed; a renewal that is refused asks for a new sign-in, one that is slowed down or finds no network leaves the account in use.
