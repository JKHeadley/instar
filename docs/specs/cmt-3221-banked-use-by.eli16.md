# Use the Codex accounts whose banked credits expire first (CMT-3221)

Some Codex accounts carry banked "reset credits". Each credit has an expiry date, and an unused credit is simply lost. Until now, Instar chose which Codex account a new session runs on by when each account's weekly window resets. It never looked at the credits, so an account with credits about to expire could sit idle while their value ran out.

Now Instar also reads each account's credit expiry dates, on the same check it already makes for the weekly window. For ordering, it counts an account's "use-by" date as whichever comes first: the weekly reset or the first credit expiry. Accounts with the soonest use-by date get new work first.

Nothing is redeemed automatically. No account is newly blocked, and Claude accounts are not affected. If the credit read fails, the account is simply ordered the way it was before.
