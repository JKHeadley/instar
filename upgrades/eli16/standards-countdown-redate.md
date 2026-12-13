# ELI16 — the 21 December standards deadlines move to two dates in 2027

## The problem in plain words

The standards registry is the list of rules every Instar change is checked against. Some of its rules admit that nothing enforces them yet. Each of those carries a date, and a check fails every commit once a date has passed. That is on purpose: an admitted gap is not allowed to sit forever.

Forty-three of those dates were the same day, 21 December 2026. From the evening of 21 December, Pacific time, every commit and every pull request in the project would have stopped at once, whatever it was about.

## The fix

The dates move. Twenty-two go to 22 March 2027 and twenty-one go to 19 April 2027. The split follows the registry's families so that related rules share a date: The Substrate, Shipping and the registry's closing sections take March, and Building takes April. One other date, 26 February 2027, was already set and is not touched.

## What changed and what didn't

No rule is reworded and none is closed. The only change to the registry is the date on 41 lines.

Four of the gaps have had a guard built since September. Each guard was read against the sentence it is meant to answer, and each still leaves a doubt, so those four get a new date like the rest. The review report says what each guard checks and what it does not.

Three review records are refreshed, because the registry keeps a record of the exact text each family was reviewed at, and a changed date changes that text.

Nothing is safer after this change. The same gaps come due again on the two new dates.

The registry is a protected file, so this cannot merge until the owner approves the pull request himself. Undoing it is a plain revert, which needs the same approval and brings the 21 December date back.
