# Search inside one conversation: side effects

**Change class:** capability — ladder: not applicable: The web panel exposes the existing conversation filter and history reader. No configuration flag, automated action or server capability changes state.

Tier 1. Runtime file: dashboard/console/chat-search.js, dashboard/console/chats.js, dashboard/console/console.css. Test file: tests/integration/console-project-list-first-screen.test.ts, tests/unit/console-chat-list-states.test.ts, tests/unit/console-chats-page.test.ts.

- **Harm removed.** Finding a message in a long conversation meant scrolling through earlier messages or searching across other conversations.
- **Smallest change.** Use the existing search field inside the open conversation and let the reader choose a day.
- **Left out on purpose.** Jump to date looks for an available message on that day. Earlier messages may still need loading. Media filters still omit Slack attachments and sent Telegram media. Sender filters distinguish people from the agent and cannot select a person by name.
- **Over-block and under-block.** A limited history can leave out messages. Finding one message on a day does not establish which came first.
- **Failure.** A reply must identify the open conversation. A refusal for the current history clears the search. A late answer cannot restore the old results.
- **Does the server wait?** Looking farther back uses the existing limit of five history pages per attempt. The reader can continue.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The full conversation reference travels with each search. A missing computer can limit the results. The existing server checks access.
- **External surfaces.** The web conversation list, the search panel and the open conversation.
- **Rollback.** Revert the dashboard change and reload the page. Stored messages and indexes need no conversion.
- LIVE: To be looked at after the installation: search two test conversations for the same word, open a match, choose a day, then return to the list at phone and desktop widths.

## Seen before

The conversation list already offered word and meaning search with filters. The open chat could locate a source message and load earlier pages. This change reuses those controls and the existing conversation reference.

## Constitution check

The January 1, 2027 review at 04:48 Pacific checked 113 standards and raised two questions.

1. Maturation Path. This is a capability. The earlier explanation relied on who starts the search. The relevant boundary is what changes on installation. The web page exposes an existing conversation filter and history reader. No server feature, configuration switch or autonomous action changes state. The panel starts closed. Verify that ordinary search still works, then compare one conversation with the same query across all conversations. Revert the page change if a match from another chat appears or the original search becomes inaccessible.
2. Multiple computers. The page uses the existing pooled search. It keeps matching replies from available computers and shows coverage gaps even when no match comes back. It cannot recover unreplicated messages from an unavailable computer. A partial answer therefore cannot establish that a message is absent. No stored history moves, no local copy is removed and no new dependency on a particular computer is introduced.

## Framework generality

The web page uses the same search and history requests for all agent frameworks.
