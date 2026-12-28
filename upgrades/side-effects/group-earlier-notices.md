- **Harm:** Several chats called Attention could look equally current. Opening the wrong one could make a question easy to miss.
- **Smallest change:** The dashboard labels the configured chat as current and puts verified earlier chats under it. A question link and an unread badge remain visible when the section is closed.
- **Left out on purpose:** No chat is renamed, combined or deleted. The installation does not create a history record. Server paging is unchanged.

# Side-Effects Review — Group: earlier Attention chats are easier to find

**Version / slug:** `group-earlier-notices`

**Change class:** correction — corrects: observed: Several chats called Attention could look equally current. Opening the wrong one could make a question easy to miss. — surface: The All tab in Conversations shows the current chat, a section for earlier notices and a link to an outstanding question when one is available.

## Summary of the change

The dashboard labels the configured chat as current and puts verified earlier chats under it. A question link and an unread badge remain visible when the section is closed. Grouping appears only on a computer where the earlier chats have been verified and recorded locally. A computer without this record shows the ordinary list. The dashboard still names a computer that could not be reached.

## Composition

The single member is upgrades/side-effects/earlier-notices.md, with its plain record upgrades/side-effects/earlier-notices.eli16.md and its release fragment upgrades/next/earlier-notices.md.

## Decision-point inventory

The server checks the configured destination and the first 128 entries of the optional history record against local topic mappings and read permissions. The dashboard uses the returned references to group chats, counts unread messages from earlier loaded chats and uses the existing question list for its link.

## 1. Over-block

If the record is missing or unreadable, the list stays ungrouped. If the current chat has yet to load, the earlier chats keep their own rows. Entries beyond the record limit remain separate.

## 2. Under-block

A chat with the same title stays independent unless a local record identifies it as an earlier destination. A reader without access to a history sees no reference to it. Only the authorized chat references are returned. The supporting evidence stays on the computer.

## 3. Level-of-abstraction fit

Simplest sound route: The server checks local evidence and permissions. The dashboard controls how the owner sees those chats. The underlying conversations keep their own addresses.

## Framework generality

The dashboard uses the existing conversation list and the local Telegram topic settings. This behavior is independent of the model and session framework.

## 4. Signal and authority

The existing access check applies to each chat. Only an owner read can show the grouping. A title or a reply from another computer cannot establish a connection between chats. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

Grouping uses explicit local records and the existing permission checks. No model makes a decision.

## 5. Interactions

The browser uses the existing message links and unread counts. Each chat keeps its own pin and its own read state. If the record is missing or unreadable, the list stays ungrouped. If the current chat has yet to load, the earlier chats keep their own rows.

## 6. External surfaces

The All tab in Conversations shows the current chat, a section for earlier notices and a link to an outstanding question when one is available.

## 6b. Operator-surface quality

The owner can tell which chat receives notices and can reach earlier messages without losing the unread count. The separate question link stays available when the section is closed. No approval or new permission is needed.

## 6c. Delight the user

The pictures show an invented conversation list. The owner can find a question in an earlier chat while keeping a different chat of the same name separate.

At 390 pixels wide

- Before: upgrades/side-effects/shots/earlier-notices/before-notices-390.png

![Before at 390 pixels](upgrades/side-effects/shots/earlier-notices/before-notices-390.png)

- After: upgrades/side-effects/shots/earlier-notices/after-notices-390.png

![After at 390 pixels](upgrades/side-effects/shots/earlier-notices/after-notices-390.png)

- Expanded: upgrades/side-effects/shots/earlier-notices/open-notices-390.png

![Expanded at 390 pixels](upgrades/side-effects/shots/earlier-notices/open-notices-390.png)

- Closed again: upgrades/side-effects/shots/earlier-notices/closed-notices-390.png

![Closed again at 390 pixels](upgrades/side-effects/shots/earlier-notices/closed-notices-390.png)

- Without a history record: upgrades/side-effects/shots/earlier-notices/empty-notices-390.png

![Without a history record at 390 pixels](upgrades/side-effects/shots/earlier-notices/empty-notices-390.png)

At 1280 pixels wide

- Before: upgrades/side-effects/shots/earlier-notices/before-notices-1280.png

![Before at 1280 pixels](upgrades/side-effects/shots/earlier-notices/before-notices-1280.png)

- After: upgrades/side-effects/shots/earlier-notices/after-notices-1280.png

![After at 1280 pixels](upgrades/side-effects/shots/earlier-notices/after-notices-1280.png)

- Expanded: upgrades/side-effects/shots/earlier-notices/open-notices-1280.png

![Expanded at 1280 pixels](upgrades/side-effects/shots/earlier-notices/open-notices-1280.png)

- Closed again: upgrades/side-effects/shots/earlier-notices/closed-notices-1280.png

![Closed again at 1280 pixels](upgrades/side-effects/shots/earlier-notices/closed-notices-1280.png)

- Without a history record: upgrades/side-effects/shots/earlier-notices/empty-notices-1280.png

![Without a history record at 1280 pixels](upgrades/side-effects/shots/earlier-notices/empty-notices-1280.png)

## 7. Multi-machine posture

Grouping appears only on a computer where the earlier chats have been verified and recorded locally. A computer without this record shows the ordinary list. The dashboard still names a computer that could not be reached.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The owner can identify the current chat and still reach earlier questions. The regression cases cover a changed destination, a damaged record, access restrictions, repeated list entries and the visibility of unread messages and questions.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The display change starts no task and adds no retry or timer.

## Evidence pointers

tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts. The regression cases cover a changed destination, a damaged record, access restrictions, repeated list entries and the visibility of unread messages and questions.

## Seen before

Seen before the change, several separate Telegram conversations had the same display name. Some keys appeared again on later pages from the pool. The dashboard now also keeps a single copy when one response repeats a key.

## Constitution check

The review checked 113 standards and raised four concerns. The limit on the first 128 history entries bounds the work on each list request. A later chat may remain outside the group. Its ordinary conversation remains available under the existing access rules.

A machine can verify a relationship only against the history available there. Copying the grouping record could identify an earlier chat to someone on another machine without local evidence. The dashboard therefore shows the group only where that evidence has been recorded. Other machines keep their ordinary lists.

The relationship between chats can itself disclose information. The owner can see the grouping only for accessible chats. A team member with access to one of those chats still has the ordinary list. This change does not add a separate permission to see relationships.

The browser checks used invented conversations and verified the destination address of each link. They did not load a real history. After installation the remaining check is to open an earlier conversation from the live dashboard and verify that its history loads.

## Second-pass review

**Reviewer:** Ladder Operations independently reviewed the code. The ten browser pictures of invented conversations were opened by the reviewer from Dashboard Makeover.

**Verdict:** PASS on the code

Earlier notices require a verified local record and an accessible topic. The owner can still see the unread count and reach a question when the section is closed. A damaged record leaves the original list available. The list still names a computer that could not be reached.

The dashboard review covered the All tab at both widths. The browser followed the links as far as their destination addresses. It did not read the conversations behind them.

At 390 pixels, before-notices-390.png and after-notices-390.png show the difference. The older chat appears in open-notices-390.png. In closed-notices-390.png the question and unread count remain visible. In empty-notices-390.png there is no sign of an earlier chat.

At 1280 pixels the same checks appear in before-notices-1280.png, after-notices-1280.png, open-notices-1280.png, closed-notices-1280.png and empty-notices-1280.png. The unrelated conversation keeps its own row.
