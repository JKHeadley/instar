# Side-Effects Review — Approve and Hold under a Telegram message that links one work card

**Version / slug:** `work-card-telegram-buttons`

**Change class:** capability — ladder: not applicable: the owner decided on 2 December 2026 that one tap approves everyday work on every surface, so it is on wherever Telegram and the Work Board are on, with no rollout switch

- Harm and count: the owner decided on 2 December 2026 that everyday work costs one tap on any surface, Telegram included. A work card still needed the app or the dashboard and a sign-in. Measured on 24 December 2026 on one live board: five cards waited for the owner; all five were project cards that the server writes and that already have a Telegram button of their own; no card written by an agent waited. So the harm is in the design, and its size today is zero waiting cards.
- Smallest change: two buttons and one line under a reply that links exactly one everyday card that waits; the tap ends in the Work Board's own owner action. A card can say what it asks to allow.
- Left out: buttons in Slack; one-tap approval inside the app; buttons on a message that another machine sends for this one.

## What this composition holds

| Part | What it does |
|---|---|
| src/core/ownerActionLevels.ts | the owner's list of everyday, sensitive and protected acts, once |
| src/core/WorkCardStore.ts, src/core/WorkBoardService.ts, src/core/workBoardViews.ts | the field `act`: part of what an approval covers; it can be raised, never lowered |
| src/server/workCardTelegramTap.ts | which card may carry the buttons, what they are bound to, and what a tap may do |
| src/server/routes.ts, src/messaging/TelegramAdapter.ts | the reply that carries the buttons, and the way of the tap |
| src/data/awareness/work-board-cards-instead-of-asking.md | tells the agent to name the act |
| tests in tests/unit, tests/integration and tests/e2e | the rules, the real routes and the booted server |

## Decision points
- **Does this card get buttons?** Only if it names an everyday act, the agent carries it, it waits for a go-ahead, and it is not one the server writes, not an app version, not marked for the phone, and holds no bound decision, open or answered. A card that names no act counts as sensitive, inward work too.
- **Does this tap count?** Only if the process that polls Telegram proved it, the sender's number is the owner's and no bot's, and the chat is the agent's own. The button holds a digest of what the card asks, of its last material change, of every decision taken on it and of the topic. A text changed and changed back therefore still ends the button. If any of them differs, nothing changes.

## Side-effects questions
1. **Over-block:** a decision or an edit between message and tap makes the button old, and it says so. The link in the message still leads to the card.
2. **Under-block:** the server cannot see that a writer named an everyday act for sensitive work. The yes on a card covers the work of the card only. Lasting access, spending and secrets keep their own gates inside that work, and the line above the buttons names the card and the act.
3. **Level of abstraction:** the approval itself is `performOwnerTap`, the same call the dashboard and the app use.
4. **Signal vs authority:** the authority is the owner's (docs/signal-vs-authority.md). The code only decides whether a tap is the owner's and for which card.
5. **Interactions:** a changed act counts as a material change: it voids an earlier approval, and finished cards need a person to reopen them. The same tap delivered twice has one effect. After a tap the buttons give way to a label that carries no card.
6. **External surfaces:** one added line and two buttons in the agent's own Telegram topics. The line is written after the message check and holds only the card's title, cleaned of formatting, and the act.
7. **Multi-machine posture:** the card travels between machines as before. A machine that sends through another one adds neither line nor buttons. A machine on an older version does not know `act`, reads an approval of such a card as not given, and so asks again instead of starting. Two machines that write an act at the same time agree on the higher one.
8. **Rollback cost:** revert the commit. Buttons already sent then do nothing.
9. **A failure after a saved tap:** if the board saves the decision and the entry in its conversation fails afterwards, Telegram shows no answer (the route returns 500). The card is decided; a second tap says that it is already decided.

## Framework generality
The same for claude-code, codex-cli and gemini-cli sessions: the server adds the buttons to a reply, whichever program wrote it.

## Self-action
unbounded-self-action: none. No timer, retry, message or session is added; one tap makes one record.

## 6b. Operator-surface quality
The two choices stand under the message, in plain words, reachable with one thumb. Hold can be released in the app. No id or code is shown.

## 6c. Delight the user
Before: a message with a link; to say yes, the person opens it, signs in and presses Approve. After: the same message with one line that names the card and two buttons; after the tap, "Approved. The work can start." and a label under the message. Telegram draws the buttons itself, in the same way as for the buttons the agent already sends.

- Screenshots: no visible change — no page, app screen or stylesheet of this repository changes; the buttons are drawn by Telegram and no picture of a live phone was taken

## Class-Closure Declaration
`unbounded-self-action`: closure n/a. A person's tap starts one write.

## Seen before
- **Searched:** the history of main and the pull requests for approval buttons on work cards in Telegram
- **Found:** buttons for a trust request, for pairing and for a finished project exist; none for an ordinary work card
- **Differs:** this change uses the Work Board's own approval and adds no second kind of yes

## Constitution check
One completed run on 24 December 2026, 112 standards, three points. (1) The named act decides whether buttons appear, and a wrong name is not detected: true and stated above; a card without a name now counts as sensitive, inward work too, and the message names card and act. (2) Slack has no such buttons: left out on purpose, the link works there. (3) The length of the digest in the button: it is what fits into the 64 bytes Telegram allows. After that run the binding to topic and earlier decisions was added, on the finding of a second reader.

## Second-pass review

**Reviewer:** Identity and Security Levels, and Ladder Operations; neither wrote this change.

Identity and Security Levels, who did not write this change, read the first form on 24 December 2026 and found four points: an act raised after the yes, old Hold buttons, unnamed inward cards, and the missing binding to the topic. All four are repaired and have tests. A second reading found two more, repaired and tested too: a text changed and changed back, and two machines that write an act at once. After that the reviewer passed the product files; only two test files changed since. Ladder Operations, who did not write this change either, read the finished form and its complete test run on 25 December 2026 and found nothing further.
