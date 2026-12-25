On 22 December 2026, seven conversations started on one account at 91 percent while two accounts due within about six minutes stood at about 50 percent. They were moved by hand.
The smallest change groups eligible resets within one hour of the earliest reset and chooses the most-room account inside that group.
Left out: an even spread over all accounts, counting starts since the last usage reading, explicit pins, fixed conversation accounts and account history. Callers without a shared candidate group keep strict timestamp order.

# Near reset times count as one placement group

**Change class:** correction — corrects: observed: eligible accounts with reset times only minutes apart were ordered by timestamp even when the earlier account was nearly full — surface: subscription account placement for new sessions and internal calls

## 1. Decision points

No new operator decision is added. The existing placement authority uses the earliest eligible reset as the group anchor and the existing room measure as the tie-breaker.

## 2. Over-block

An account whose reset is within one hour of the earliest reset may be selected over the earliest timestamp when it has more room. An account beyond that hour remains ordered by reset time.

## 3. Under-block

The one-hour width is fixed. It does not account for provider changes after the reading, and an account can still receive several starts before a new reading arrives. Existing quota walls remain enforced.

## 4. Interactions

The same anchor is passed by rankAccounts, the scheduler fallback, internal-call placement and both wall-rescue paths. Explicit pins and fixed conversation placement bypass this choice as before.

## 5. External surfaces

No new route, message, dashboard field or credential is exposed. The only visible effect is which eligible account starts a new piece of work.

## 6. Operator surface

No new prompt or setting is added. Existing account and quota status views continue to report the measured values and reset times.

## 7. Framework generality

The rule applies to Codex and Claude account placement when the shared reset-order path is used. Provider-specific eligibility, pace checks and model restrictions remain unchanged.

## 8. Multi-machine posture

Each machine makes the choice from its own eligible account readings. Replication, fixed account assignments and session history are unchanged.

## Class-Closure Declaration

unbounded-self-action: not applicable. This changes a bounded choice among already eligible accounts and adds no timer, retry or loop.

## Seen before

Searched the reset-order callers and related placement tests. The reproduced failure was the near-reset burst that repeatedly selected the nearly full account. No second defect shape was found. The change differs by making the group anchor explicit and stable across input order.

## Constitution check

One constitution check was run on the final text. It found no new authority, spending, credential exposure or operator decision. The change is reversible, preserves explicit pins and keeps strict ordering outside the one-hour group.

## Second-pass review

**Reviewer:** Token Pacing (not the author)

Concur with the review, at head 102d3b427b3e958e8f842a92ae864f6940b44d23.

- Read: the four source files and all test changes. Every caller of the weekly-reset order in `src` passes the soonest date of its own list, so each picker uses the same rule.
- An earlier version compared accounts in pairs. A replay with real dates showed that the winner then depended on the order of the list. One group around the soonest date removes that.
- An earlier version took effect in one of five places only, because its tests used that one place. The final tests also go through the start of a Codex session, the general account choice and the internal calls.
- Two older tests had resets seven minutes apart and expected the sooner one to win. Their dates were moved outside the hour; what they check is unchanged.
- Width of one hour: in the readings of one agent the near ties lie within about six minutes, and the next smallest gap between two weekly resets is about three hours.
- Known limit, accepted: several starts before the next usage reading still go to the same account, now one with room.
- Simplest route: one comparison line, one helper and one constant. Keep all three; nothing further to cut.
