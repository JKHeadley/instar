# To zero that nobody knows, and complete account copies

**Change class:** correction — corrects: observed: on 25 December 2026 the Costs page said "No pay-per-use cost" while none of the tokens in the ledger had a price; in December 2026 the log of a server showed repeated refusals of account records it was about to send to the other machines, and in the reproduced case the cause was one usage window with an empty reset time — surface: the headline of the Costs page and the copies of account readings on the other machines of an agent

These two small changes share no file and are tested together.

The Costs page said "No pay-per-use cost" even when some of the use had no price on file, so nobody could know that. It now says "No pay-per-use cost recorded" in that case, and the line under it still tells how many tokens have no price. This does not mean that you were charged. A real zero reads as before, and no amount changes.

An agent can run on several machines, and each tells the others how much of its subscription allowances is used. When a window of an allowance has just ended and nobody has used the account since, there is no next reset time. The check on outgoing records refused such a record as a whole, so the other machines kept an old copy. Now the sender leaves out only that one window and the rest goes through.

To undo both, revert the change.

## The Costs page no longer claims a zero it cannot know

The Costs page adds up what pay-per-use AI services cost. To do that it needs a price for each kind of token. When a price is missing, the tokens are counted, but they add nothing to the sum.

On 25 December 2026 none of the tokens in one ledger had a price. The sum was therefore 0 dollars, and the headline said "No pay-per-use cost". That is like a shop receipt on which every price is missing: the total says 0, but that does not mean the shopping was free. The smaller line did say that the tokens had no price. The headline, which most people read first, still claimed a zero that nobody could know.

Now the headline says "No pay-per-use cost recorded" in this case. That is true: nothing was recorded. It also does not suggest a charge, because nobody knows of one either. The line with the number of tokens without a price stays where it was.

When every token has a price, or runs on a subscription, a zero is a real zero, and the headline still says "No pay-per-use cost". Sums above zero read as before. No amount on the page changes.

To undo the change, revert it.

## An account reading with an empty reset time reaches the other machines

> The one-line version: when one part of an account's usage reading has no reset time, leave out that part instead of losing the whole record.

## The problem in one breath

An agent can run on several machines. Each machine tells the others which subscription accounts it knows and how much of their allowance is used. Allowances come in windows, for example five hours or a week. When a window has just ended and nobody has used the account since, there is no next reset time, and the reading holds an empty one. The check on outgoing records refuses an empty time, and it refuses the whole record, not only that window. So the other machines kept an old copy for that account. No screen reads those copies today; the account pages ask each machine directly. On one machine the log shows this 206 times between 20 and 25 December 2026, and it writes at most one entry every ten minutes.

## What already exists

- **The sender** makes a small copy of the account without its login and passes it on.
- **The check** runs before sending and again on arrival. It refuses anything that does not have the exact expected form.

## What this adds

The sender leaves out a window whose reset time cannot be read as a date. Everything else in the record is sent as before. The check stays as strict as it was. That matters, because a machine that has not been updated uses the old check: a looser check on this side would not help there, but a record without the empty window passes everywhere.

## The safeguards

- A missing window means "not known". It is never shown as 0% or 100% used.
- The machine's own reading is not changed, only the copy it sends.
- No login or password is part of this record, before or after.

## What you need to decide

Nothing. Undoing it is one revert.
