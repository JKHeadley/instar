# Old chats stay folded while a computer gives no usable answer: side effects

**Change class:** correction — corrects: observed: old chats of the agent itself left their fold for a moment while another computer gave no usable answer — surface: the list of conversations

Tier 1. Runtime file: src/server/mobileConversationRoutes.ts. Test file: tests/unit/conversation-list-telegram-partial.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts.

- **Harm removed.** Old chats in which no message of a person was found stand folded in the list. While another computer of the same agent gave no usable answer, they all jumped into the open list and went back a moment later. Seen twice in the live list.
- **Smallest change.** One more line where a failed read gets its name. A signed read that ends with a bare server error, without a reason, is now called unreachable.
- **Left out on purpose.** Every other reason that opens the folds: a refusal that names its reason, a machine that could not read its own list, a broken answer, a missing right, and an address that may not be asked. Also the rows shown for a silent machine, the time a read may take, and the list of machines that failed.
- **Over-block and under-block.** A machine that is awake but gives only a bare server error counts like one that is off. A chat for which it alone knows a line of a person could then stand folded until it answers again, as with a machine that is off today.
- **Failure.** No answer of any kind makes a chat folded that has a known line of a person, is unread, pinned, in use or a project.
- **Does the server wait?** No wait is added and none is longer.
- **Layer and authority.** No new authority. No machine, person or right is added. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about more than one machine: the machine that answers the page asks the others and folds only when none of them objects. A machine without a usable answer objects to nothing, as one that is off.
- **External surfaces.** The list of conversations: old agent chats keep their place while a machine gives no usable answer.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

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

## Framework generality

No framework difference. The list is built by the server.
