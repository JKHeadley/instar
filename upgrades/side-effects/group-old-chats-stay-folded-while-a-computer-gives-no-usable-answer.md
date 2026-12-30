- **Harm:** Old chats in which no message of a person was found stand folded in the list. While another computer of the same agent gave no usable answer, they all jumped into the open list and went back a moment later. Seen twice in the live list.
- **Smallest change:** one more line where a failed read gets its name. A signed read that ends with a bare server error, without a reason, is now called unreachable.
- **Left out on purpose:** every other reason that opens the folds: a refusal that names its reason, a machine that could not read its own list, a broken answer, a missing right, and an address that may not be asked. Also the rows shown for a silent machine, the time a read may take, and the list of machines that failed.

# Side-Effects Review — Group: old chats stay folded while a computer gives no usable answer

**Version / slug:** `group-old-chats-stay-folded-while-a-computer-gives-no-usable-answer`

**Change class:** correction — corrects: observed: old chats of the agent itself left their fold for a moment while another computer gave no usable answer — surface: the list of conversations

## Summary of the change

conversationPeerFailure in mobileConversationRoutes.ts names a failed read. For the signed read a bare HTTP 5xx now gives the name unreachable instead of signed-read-failed. The rule for silent machines loses the same pattern, because the name already says it.

## Composition

The single member is upgrades/side-effects/old-chats-stay-folded-while-a-computer-gives-no-usable-answer.md, with its plain record upgrades/side-effects/old-chats-stay-folded-while-a-computer-gives-no-usable-answer.eli16.md and its release fragment upgrades/next/old-chats-stay-folded-while-a-computer-gives-no-usable-answer.md.

## Decision-point inventory

Whether a failed read counts as a refusal. The rule looks only at whether the failure names a reason.

## 1. Over-block

Nothing is blocked. A folded chat can be opened and found as before.

## 2. Under-block

A failure with a reason still opens the folds for as long as it lasts.

## 3. Level-of-abstraction fit

Simplest sound route: the place that names the failure. The folding, the remembered rows and the list of failed machines all read that name.

## Framework generality

No framework difference. The list is built by the server.

## 4. Signal and authority

No new authority. No machine, person or right is added. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made by a model. No model call is added.

## 5. Interactions

The remembered rows of a silent machine behave as before, because a bare server error was already silent for them. The change for the later pages of the list reads the same function and joins without a clash.

## 6. External surfaces

The list of conversations: old agent chats keep their place while a machine gives no usable answer.

## 7. Multi-machine posture

This is about more than one machine: the machine that answers the page asks the others and folds only when none of them objects. A machine without a usable answer objects to nothing, as one that is off.

## 8. Rollback cost

Revert the commit. Nothing is stored.

## Conclusion

The old chats keep their place, and a refusal still opens the folds. To be looked at after the installation: the list read several times while another computer goes to sleep, and how many folded chats keep their mark in each reading.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. n/a. No action is started and nothing is repeated.

## Evidence pointers

tests/unit/conversation-list-telegram-partial.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts. To be looked at after the installation: the list read several times while another computer goes to sleep, and how many folded chats keep their mark in each reading.

## Seen before

- **Searched:** where a failed read of another machine gets its name, who uses that name, and the cases that hold the folding.
- **Found:** the folding already accepts a machine that is late or not reachable. The remembered rows of a silent machine already count a bare server error as no answer. Only the name of the failure did not say so.
- **Used again:** the name for a machine that is not reachable, and the rule for silence.
- **Differs:** a refusal always carries a reason. A bare server error carries none, whoever sent it.
- **Honest limit:** the status behind the two moments seen in the live list was not recorded. This change covers a bare server error. If it was something else, the look after the installation will show it.

## Constitution check

One completed run on the record on 29 December 2026 at 13:51 Pacific, 113 standards, 2 possible points, both answered here:

- **A bare server error can also come from a machine that is awake (Verify the State, Not Its Symbol):** that is so, and the record names it. The failure is called unreachable because no usable answer came, not because the machine is known to sleep. The same holds today for a machine that is late or off: the folding waits for none of them. A line of a person it told before stays remembered, a chat it lists later as written by a person comes back at once, and folding is display only. A machine that says it could not read its own list still opens the folds; a case holds that.
- **The live moment is looked at only after the installation (No Deferrals):** the behaviour is proven before, on both kinds of read and on the running server. What a real sleeping computer sends can only be seen on the installed version. The project that reported it looks at the list then, and the look stands in the builder's list of looks until it is done.

## Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. A bare server error of the signed read may count as unreachable for the folding. The machine stays in the list of failed machines, and which machines count as silent is unchanged.
2. The checks of the history and of messages of a person remain.
3. A refusal with a reason, a missing right, a broken answer and a machine that could not read its own list still prevent the folding.
4. The reviewer asked for one correction of words: a bare server error says only that no usable answer came, and a sleeping machine is one possible cause. The comment and this record say so now; the code is the same.
5. What was seen in the live list stays unconfirmed until it is looked at after the installation.
6. The reviewer read the cases of all three kinds and ran no tests. The test runs are listed apart.
