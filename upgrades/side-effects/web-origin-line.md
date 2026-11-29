# Side-Effects Review — web chat shows the origin line on agent messages

**Version / slug:** `web-origin-line`
**Date:** `2026-11-28`
**Author:** `echo (Telegram Parity, follow-up to app-origin-line for the web chat)`
**Second-pass reviewer:** `independent read-only reviewer (see the Second-pass review section)`

## Summary of the change

The server already sends a ready-made origin `line` on agent rows (app-origin-line, PR 4080). The web chat now renders it under the agent message text. `dashboard/console/chats-model.js` adds `originLineOf(row)` and `bubble().originLine` (agent rows only, by the server's own checks: `role === 'agent'` for app and Slack, `fromUser === false` for Telegram). `dashboard/console/chats.js` renders it as a `.chat-origin` line, includes it in the bubble repaint signature, and adds `includeOrigin=1` to the Telegram history read so Bearer reads get the row. `console.css` styles it like the existing meta line.

## Decision-point inventory

None that judges anything. `originLineOf` is presentation: it shows the server line or nothing.

## 1. Over-block

A line longer than 600 characters (above the server's maximum: four parts of at most 128 characters, the word automation, and separators), or containing a control character, line/paragraph separator, or direction mark/override, is not shown. The server never builds such a line, so this only hides malformed peer or old-build data.

## 2. Under-block

Not applicable; text is set with `textContent` (the `el` helper), never as HTML.

## 3. Level-of-abstraction fit

The browser shows the server's wording as is instead of re-deriving Telegram's rules, so every surface reads alike.

## 4. Signal vs authority compliance

Display only; no decision depends on the line.

## 4b. Judgment-point check

No judgment point added.

## 5. Interactions

The web chat's signed device reads already receive `origin`; `includeOrigin=1` matters for Bearer reads, including the pool's Bearer fallback, where the server keeps `origin` on agent rows and fans the flag out to peers (a path that already existed). A local quick read can return a row its machine did not record after a pool read got the line from the machine that did: `mergeBubbles` keeps the earlier line only when the newer reading is a miss (another machine, not found, not retained, a lookup failure) under the same display switches, or carries no origin block at all (an app event, an older server). A reading that is recorded, says `recorded: false` (the writer holds no record), reports `ambiguous`, has display off, or has any switch changed replaces it. A page built under new switches also clears lines on older loaded messages it does not return; changing even one switch blanks the whole line on those older messages until a later read returns those messages (on reopening and paging back, or a pool read that includes them), when each shows whatever line that read returns (none for a peer miss; the holder's switches for Slack holder reads). Known limits: a slow Earlier messages read started before a switch change can land after it and show lines built under the old switches until the conversation is reopened. The switches are learned from agent rows in the page, so a refresh whose newest page holds only operator messages does not clear older lines; reopening the conversation does. A block without a `line` field (a server older than the line) settles nothing and keeps a line already shown. Slack's holder read-through forwards the holder's rows as built (PR 4080), so those lines follow the holder's switches. Known limit: app replies that arrive through the live events feed carry no origin block, so a new agent reply shows its line once a history read returns that reply with its line. Older servers ignore the unknown query parameter and send no `line`: a fresh load shows nothing, and a line already on screen from a newer machine's read is kept. 

## 6. External surfaces

The web chat page only.

## 6b. Operator-surface quality

1. **Leads with the primary action?** Yes. The chat's primary action (reading and replying) is unchanged; the origin line sits under the message text, after the content, never above it.
2. **Zero raw internals as primary content?** Yes. The line is support metadata in the faint meta colour; it carries the agent, machine nickname, engine name and model id the operator already sees in Telegram, and no ids, hashes or paths. The model id (for example claude-opus-5-5) is the same name Telegram shows.
3. **Destructive actions de-emphasized?** Not applicable: the change adds no action.
4. **Plain language + phone width?** Yes. Checked at 390 wide: the line wraps inside the bubble (overflow-wrap), no horizontal scroll, same 11.5px type as the time line.

## 6c. Delight the user

Before, an agent message showed only its text and time, so there was no telling which machine or engine answered, or that a message was automated, while Telegram shows it under agent messages whose origin is recorded and displayed. Now a quiet line under the text says it, worded by the same rules as Telegram's footer. The web line uses the display setting at read time, while a Telegram footer keeps the setting it was sent under, so after a setting change the two can differ.

1. **Clear visual hierarchy:** the message text stays first and largest; the origin line and time are both small faint support lines below it.
2. **One obvious next action:** unchanged; nothing new competes with the composer.
3. **Calm spacing and type:** the line takes the meta line's size, colour and 4px gap, so the bubble gains a line that wraps at the bubble width (two lines for the session label in the 390-wide pictures) and keeps its rhythm.
4. **No internal ids or raw formatting:** only human names and the public model name; markup in a line is shown as plain text.
5. **Polish matched across surfaces:** this change touches the dashboard web chat only. Telegram already shows an origin line under agent messages; the iPhone and Mac apps render the same server field under the Apple session's work (target 30 November), built by the same rules so all surfaces read alike (each with its machine's current display setting).

Both pictures: phone, 390 wide, the same three messages (an operator question, a session reply, an automated notice), same state; built from the page's real stylesheet and the markup bubbleNode renders.

- Before: ~/echo-compute/echo/.instar/state/handoffs/telegram-parity/web-origin-line-before.png
- After: ~/echo-compute/echo/.instar/state/handoffs/telegram-parity/web-origin-line-after.png

## 7. Multi-machine posture

The line is rebuilt per machine by the server (PR 4080); the browser adds no machine-specific behaviour.

## 8. Rollback cost

Revert the three dashboard files; no stored state.

## Evidence pointers

- `tests/unit/console-chats-model.test.ts` and `tests/unit/console-chats-page.test.ts`: 128 of 128, including the new origin-line model cases (agent checks, length, refusal of control and direction characters, merge keep/clear under display switches, recorded false, ambiguous, older loaded messages, and a block without a line field) and a page test (includeOrigin=1 on every Telegram read, literal rendering of markup-like text, repaint when the line clears).
- `chief-of-staff-surfaces-wiring`, `console-chief-of-staff-needs`, `console-conversation-session` (with the page test, earlier round): 78 of 78; rerun on the final head before push.

## Second-pass review

**Reviewer:** an independent read-only reviewer subagent with no author context, on the exact uncommitted tree; it opened web-origin-line-before.png and web-origin-line-after.png and found both read well against sections 6b and 6c. Verdict: CONCUR, nothing blocking; its points were handled: the misplaced doc comment and the dangling "see below" were fixed, and the record of rounds corrected; for the model name breaking as "claude-opus-" / "5-5" the line now uses overflow-wrap: break-word, and the retaken after picture shows the browser still breaks at the hyphen, which is ordinary line breaking at that width and reads fine.

Before it, Codex CLI (`codex exec --sandbox read-only`, a different model family) ran ten rounds. Fixed along the way: a quick read erasing a line a pool read found; the length cap; agent detection by explicit role; recorded false and ambiguous keeping an old attribution; display switch changes on the same and on older loaded rows; a block without a line field from an older server; page-level coverage of the flag, literal rendering and repaint. In round 6 it opened both pictures, judged the documented display-switch timing limits acceptable for cosmetic metadata, and said to keep the design; rounds 7 to 10 raised wording only, all applied. It gave no CONCUR line.
