The pinned Dashboard message shows the dashboard PIN to every member of the Telegram group, at every start of every agent with a tunnel. That PIN approves what only the owner may approve.
The message now has the link only, and "fix dashboard" sends the PIN to the owner's private chat.
Left out: a new page to request the PIN, a stored record of deliveries, a new kind of notification, and the lines in an agent's instructions about sharing the PIN.

# The dashboard PIN is not in the group

**Change class:** correction — corrects: observed: the pinned Dashboard message on today's main carries the PIN, and a test on main expected it there — surface: pinned Dashboard message, reply to "fix dashboard"

## Summary of the change

Tier 1. The small form of #3414 by Echo. `TelegramAdapter.formatDashboardMessage` no longer takes a PIN, and the two places that handed it one are removed (`resolvedDashboardPin`, and the copy into the adapter's settings in `src/commands/server.ts`). `handleFixCommand` sends the PIN with the existing `sendToOwnerDM`. One sentence in the instructions for new agents follows.

## Decision-point inventory

One: does the reply to "fix dashboard" say that the PIN was sent. Yes only when Telegram accepted the private message.

## 1. Over-block

An owner without a private chat with the bot no longer finds the PIN in the group. The reply names three ways: open a private chat and ask again, the agent's settings, and the page in the phone app where it is turned on. #3414 kept the PIN in the group for that case; then it would stay there for exactly the owners who never open a private chat.

## 1b. Simplest robust route

Removing the line is the whole protection. The private way existed already; the change of the PIN after a backup tunnel uses it. #3414 also had a new page, a stored record of deliveries and a delivery at every start; without them nothing is sent that nobody asked for.

## 2. Under-block

The PIN stays in old copies of the message on members' phones until the message is edited at the next start, and whoever noted it still has it. This change does not replace the PIN. An agent's instructions still say to give the owner link and PIN when asked; that is a conversation and not a pinned message. The Slack message never had the PIN.

## 3. Level-of-abstraction fit

The message builder does not know the PIN any more, so it cannot show it. The command that already handles the PIN sends it.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the command is a request, and any member may write it. The recipient does not come from the request; it is the owner in the agent's own settings.

## 4b. Judgment-point check

No model judges here.

## 5. Interactions

The edit of the pinned message, its stored number and its error handling are the same. The PIN itself, its place in the vault and the tunnel notices to the owner do not change. `config.dashboardPin` in the Telegram settings was only filled at start and read by the removed code.

## 6. External surfaces

The text of one pinned group message and one reply. One private message to the owner for each "fix dashboard". The private message goes through the same send as the notice of a new PIN after a backup tunnel.

## 6b. Operator-surface quality

The pinned message says where the PIN is to be had, with the exact words to write. The reply says what happened, and if nothing was sent, what to do.

## 6c. Delight the user

One short command, and the PIN is in the private chat.

## 7. Multi-machine posture

Only the machine in charge edits the pinned message, as before. The command is answered by the machine that receives it, with the PIN of that machine, as before.

## 8. Rollback cost

A revert. Nothing is stored. After a revert the next start would show the PIN in the group again.

## Self-action

None is added. A private message is sent only as an answer to a command.

## Related work

#3414 is the first form of this change and is closed in its favour. `docs/specs/telegram-button-approval.md` names the PIN in the pinned message as a known weakness; it is a record of its time and is not edited.

## Seen before

The reply to "fix dashboard" stopped showing the PIN in the group on an earlier day; the pinned message was not changed then.

## Class-Closure Declaration

unbounded-self-action: not applicable, one answer to one command without a loop, timer or retry.

## Tests

Unit: the pinned message for both kinds of link, with a known PIN, an unresolved reference and the old placeholder, as a new message and as an edit; "fix dashboard" with and without a private chat, with a new PIN, with a PIN that cannot be read, and in another topic. The end to end test of the pinned message through the real start is kept.

## Constitution check

One run at 16:42 Pacific on 24 December on the side-effects record and the patch, by the session for ladder operations, seven advisory findings. One led to a change.

- **"An Instar Agent Always Serves a Team":** taken. The pinned line said "your private chat" to every member; it now says "the owner's private chat". That any member may write the command is as before, and the PIN goes only to the owner.
- **"Migration Parity":** existing agents get the new sentence. At every update `PostUpdateMigrator` writes the reference files anew from the same template, both for a file already in that layout and for an older one that it converts. `tests/integration/claude-md-reference-layout-migration.test.ts` runs that update and was in the focused run. AGENTS.md does not carry the sentence. Only an agent set to the full layout whose file has no instar markers keeps the old wording; it says where the PIN was, and showing it is no longer possible.
- **"Least revelation", the old PIN stays valid:** a new PIN would sign the owner out everywhere without a word from them. Whether to replace it is the owner's choice. The sentence in the instructions about giving link and PIN on request is as before and named under 2.
- **"The agent never administers its own safeguards":** as before this change; the server has to know the PIN to check it.
- **"Ownership-Gated Side Effects":** as before; the machine that receives the command answers it with its own PIN.
- **"The Person Decides; the Agent Does the Rest":** a bot cannot open a private chat, so the first word there is the owner's. After that it is one command.
- **"The boundary is checkable", questions for the operator:** none.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author, 16:42 on 24 December. It passed the code and asked for one word: the pinned line promised the private chat to every reader, and now names the owner. It confirmed that nobody reads the removed setting any more, that the placeholder is never returned as a PIN, that the private message is not written into the chat history, and that a failed send makes the reply name the other ways. It agreed that the PIN is not kept in the group for an owner without a private chat. It did not run the types.
