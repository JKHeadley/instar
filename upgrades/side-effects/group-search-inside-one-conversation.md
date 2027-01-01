- **Harm:** Finding a message in a long conversation meant scrolling through earlier messages or searching across other conversations.
- **Smallest change:** Use the existing search field inside the open conversation and let the reader choose a day.
- **Left out on purpose:** Jump to date looks for an available message on that day. Earlier messages may still need loading. Media filters still omit Slack attachments and sent Telegram media. Sender filters distinguish people from the agent and cannot select a person by name.

# Side-Effects Review — Group: search inside one conversation

**Version / slug:** `group-search-inside-one-conversation`

**Change class:** capability — ladder: not applicable: The web panel exposes the existing conversation filter and history reader. No configuration flag, automated action or server capability changes state.

## Summary of the change

The same field moves between the list and the open conversation. The browser checks each match before displaying it or counting it.

## Composition

The single member is upgrades/side-effects/search-inside-one-conversation.md, with its plain record upgrades/side-effects/search-inside-one-conversation.eli16.md and its release fragment upgrades/next/search-inside-one-conversation.md.

## Decision-point inventory

The full reference includes the Slack holder. A change of holder invalidates pending searches even when the numeric identifier stays the same.

## 1. Over-block

A reply without a matching reference cannot supply a result. A temporary connection failure alone does not revoke access.

## 2. Under-block

A delayed reply could show old text after a switch. Clearing the search also invalidates its pending replies.

## 3. Level-of-abstraction fit

Simplest sound route: The browser manages the selected conversation and the local calendar. The server retains its visibility checks.

## Framework generality

The web page uses the same search and history requests for all agent frameworks.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Word and meaning search share the existing filters. Selecting a match uses the existing history controls.

## 6. External surfaces

The web conversation list, the search panel and the open conversation.

## 6b. Operator-surface quality

Open a conversation and choose Search this conversation. Enter words or choose a day and press Jump to date.

## 6c. Delight the user

The light theme pictures use invented messages. The earlier page had no search inside the conversation, so each comparison starts with the same open chat at that width. The new panel offers words or a calendar day. After a reply, the panel scrolls to show the search modes and the answer. Scroll back inside the panel to edit the words or filters. At both widths the two buttons fit above the empty message and the single match. The browser checks used simulated replies and desktop Chromium at two sizes. They do not cover a physical phone or its keyboard.

Panel at 390 pixels

- Before: upgrades/side-effects/shots/search-inside-one-conversation/before-panel-390.png

![Before: panel at 390](shots/search-inside-one-conversation/before-panel-390.png)

- After: upgrades/side-effects/shots/search-inside-one-conversation/after-panel-390.png

![After: panel at 390](shots/search-inside-one-conversation/after-panel-390.png)

Empty at 390 pixels

- Before: upgrades/side-effects/shots/search-inside-one-conversation/before-empty-390.png

![Before: empty at 390](shots/search-inside-one-conversation/before-empty-390.png)

- After: upgrades/side-effects/shots/search-inside-one-conversation/after-empty-390.png

![After: empty at 390](shots/search-inside-one-conversation/after-empty-390.png)

Match at 390 pixels

- Before: upgrades/side-effects/shots/search-inside-one-conversation/before-match-390.png

![Before: match at 390](shots/search-inside-one-conversation/before-match-390.png)

- After: upgrades/side-effects/shots/search-inside-one-conversation/after-match-390.png

![After: match at 390](shots/search-inside-one-conversation/after-match-390.png)

Panel at 1280 pixels

- Before: upgrades/side-effects/shots/search-inside-one-conversation/before-panel-1280.png

![Before: panel at 1280](shots/search-inside-one-conversation/before-panel-1280.png)

- After: upgrades/side-effects/shots/search-inside-one-conversation/after-panel-1280.png

![After: panel at 1280](shots/search-inside-one-conversation/after-panel-1280.png)

Empty at 1280 pixels

- Before: upgrades/side-effects/shots/search-inside-one-conversation/before-empty-1280.png

![Before: empty at 1280](shots/search-inside-one-conversation/before-empty-1280.png)

- After: upgrades/side-effects/shots/search-inside-one-conversation/after-empty-1280.png

![After: empty at 1280](shots/search-inside-one-conversation/after-empty-1280.png)

Match at 1280 pixels

- Before: upgrades/side-effects/shots/search-inside-one-conversation/before-match-1280.png

![Before: match at 1280](shots/search-inside-one-conversation/before-match-1280.png)

- After: upgrades/side-effects/shots/search-inside-one-conversation/after-match-1280.png

![After: match at 1280](shots/search-inside-one-conversation/after-match-1280.png)

## 7. Multi-machine posture

The full conversation reference travels with each search. A missing computer can limit the results. The existing server checks access.

## 8. Rollback cost

Revert the dashboard change and reload the page. Stored messages and indexes need no conversion.

## Conclusion

A reader can find a message without mixing in results from other conversations. Use the same word in two conversations. Check that each search shows and counts only its own match. Switch conversations before a reply arrives and verify that the old result stays gone.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Leaving the conversation clears the search. No message is sent.

## Evidence pointers

tests/integration/console-project-list-first-screen.test.ts, tests/unit/console-chat-list-states.test.ts, tests/unit/console-chats-page.test.ts. Use the same word in two conversations. Check that each search shows and counts only its own match. Switch conversations before a reply arrives and verify that the old result stays gone.

## Seen before

The conversation list already offered word and meaning search with filters. The open chat could locate a source message and load earlier pages. This change reuses those controls and the existing conversation reference.

## Constitution check

The January 1, 2027 review at 04:48 Pacific checked 113 standards and raised two questions.

1. Maturation Path. This is a capability. The earlier explanation relied on who starts the search. The relevant boundary is what changes on installation. The web page exposes an existing conversation filter and history reader. No server feature, configuration switch or autonomous action changes state. The panel starts closed. Verify that ordinary search still works, then compare one conversation with the same query across all conversations. Revert the page change if a match from another chat appears or the original search becomes inaccessible.
2. Multiple computers. The page uses the existing pooled search. It keeps matching replies from available computers and shows coverage gaps even when no match comes back. It cannot recover unreplicated messages from an unavailable computer. A partial answer therefore cannot establish that a message is absent. No stored history moves, no local copy is removed and no new dependency on a particular computer is introduced.

## Second-pass review

**Reviewer:** Dashboard Makeover reviewed the pictures independently of the implementation author.

**Verdict:** PASS for the web layout on 67dcd8a2900d7535551f8c5b5dbb68f078939b30 against 31cf6d27309bf2b515ead90d37bdf918e4c87c5b. On January 1, 2027 at 04:47 Pacific I compared the open conversation at 390 by 844 and 1280 by 728. I checked an empty result and one matching message with Filters open and closed at each width. Both mode buttons were fully visible in every case. The first match ended at pixel 307, inside the panel at both widths. Choosing the match highlighted the intended message. The desktop action returned focus to the empty list field. On the phone layout Back cleared the field without focusing it.

The earlier revision clipped the mode buttons in the narrow empty view. The revised position fixes that. I used invented data in Chromium with the light theme. The three before images at each width show the same chat because the earlier page had no corresponding panel.

Pictures inspected in the comparison include before-panel-390.png, after-panel-390.png, before-empty-390.png, after-empty-390.png, before-match-390.png, after-match-390.png, before-panel-1280.png, after-panel-1280.png, before-empty-1280.png, after-empty-1280.png, before-match-1280.png, after-match-1280.png.
