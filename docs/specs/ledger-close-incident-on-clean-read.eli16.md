# Sign-in problems close when the account is clean again (ELI16)

Each machine keeps a small log of sign-in problems per account. A problem opens when the account's token stops working, and it should close when the account works again.

The usage checker closed a problem only when it was the one that saw the account come back. If someone signed the account in another way (from the dashboard, from another machine's browser, or by hand), the account was already marked working before the checker looked. The checker then saw a working account, a "clean read", but not a "came back" event, so the problem was never closed.

Now a clean read also closes an open problem. If there is no open problem, nothing happens. If the credential can't be read, the problem stays open.
