# Earlier Attention chats are easier to find: side effects

**Change class:** correction — corrects: observed: Several chats called Attention could look equally current. Opening the wrong one could make a question easy to miss. — surface: The All tab in Conversations shows the current chat, a section for earlier notices and a link to an outstanding question when one is available.

Tier 1. Runtime file: dashboard/console/chats-model.js, dashboard/console/chats.js, src/server/AgentServer.ts, src/server/mobileConversationRoutes.ts. Test file: tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts.

- **Harm removed.** Several chats called Attention could look equally current. Opening the wrong one could make a question easy to miss.
- **Smallest change.** The dashboard labels the configured chat as current and puts verified earlier chats under it. A question link and an unread badge remain visible when the section is closed.
- **Left out on purpose.** No chat is renamed, combined or deleted. The installation does not create a history record. Server paging is unchanged.
- **Over-block and under-block.** A chat with the same title stays independent unless a local record identifies it as an earlier destination. A reader without access to a history sees no reference to it.
- **Failure.** If the record is missing or unreadable, the list stays ungrouped. If the current chat has yet to load, the earlier chats keep their own rows.
- **Does the server wait?** The first owner read checks local settings against the topic list already in memory. It makes no extra request to another computer and reads no chat history.
- **Layer and authority.** The existing access check applies to each chat. Only an owner read can show the grouping. A title or a reply from another computer cannot establish a connection between chats. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Grouping appears only on a computer where the earlier chats have been verified and recorded locally. A computer without this record shows the ordinary list. The dashboard still names a computer that could not be reached.
- **External surfaces.** The All tab in Conversations shows the current chat, a section for earlier notices and a link to an outstanding question when one is available.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

## Seen before

Seen before the change, several separate Telegram conversations had the same display name. Some keys appeared again on later pages from the pool. The dashboard now also keeps a single copy when one response repeats a key.

## Constitution check

The review checked 113 standards and raised four concerns. The limit on the first 128 history entries bounds the work on each list request. A later chat may remain outside the group. Its ordinary conversation remains available under the existing access rules.

A machine can verify a relationship only against the history available there. Copying the grouping record could identify an earlier chat to someone on another machine without local evidence. The dashboard therefore shows the group only where that evidence has been recorded. Other machines keep their ordinary lists.

The relationship between chats can itself disclose information. The owner can see the grouping only for accessible chats. A team member with access to one of those chats still has the ordinary list. This change does not add a separate permission to see relationships.

The browser checks used invented conversations and verified the destination address of each link. They did not load a real history. After installation the remaining check is to open an earlier conversation from the live dashboard and verify that its history loads.

## Framework generality

The dashboard uses the existing conversation list and the local Telegram topic settings. This behavior is independent of the model and session framework.
