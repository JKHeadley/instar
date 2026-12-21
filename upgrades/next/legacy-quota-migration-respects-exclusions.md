# The older quota migration skips accounts you set aside

## What Changed

When quota runs high, an older part of Instar can switch the whole machine to another Claude login. It did not read the record of accounts the operator set aside. It now skips those logins when it chooses, checks again just before it switches, and checks once more before it writes the login. If an account is set aside while a switch is under way, the switch is cancelled and the stopped jobs start again. If every other login is set aside, the existing protection still applies: a pause at 90 percent and a stop at 95 percent.

## What to Tell Your User

If you set an account aside, the automatic switch on high usage leaves it alone too. You can still switch to it yourself with the switch-account command. The record belongs to one machine: set the account aside on each machine where you want this.

## Summary of New Capabilities

None. A set-aside account that Instar cannot match to a known login holds automatic switches, and the log says how that ends.

## Evidence

Unit, integration and end-to-end tests cover the choice, the 90 and 95 percent limits with every other login set aside, an unknown account id, recovery by mapping and by expiry, and a late cancellation. Not run with real logins.
