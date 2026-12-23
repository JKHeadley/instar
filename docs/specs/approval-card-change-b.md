---
title: "One Approve button in Telegram for everyday tool requests"
slug: approval-card-change-b
parent: trust-journey
amends: "docs/specs/trust-journey.md, decision 5 (What counts, Ingress, Acceptance) and section 2 (The yes), for everyday tool requests only"
author: Echo
tier: 2
parent-principle: "Agent Proposes, Operator Approves"
eli16-overview: docs/specs/approval-card-change-b.eli16.md
review-convergence: "2026-12-22T23:44:39.000Z"
review-iterations: 1
review-completed-at: "2026-12-22T23:44:39.000Z"
review-report: "docs/specs/reports/approval-card-change-b-convergence.md"
approved: true
approved-by: "Echo (One Decision Card), after one independent round by Identity and Security Levels; scope settled by the Chief of Staff on the owner's agreement of 2 December (153102). The owner has not approved this text."
related-work-review-sha256: 0f5af0536093f7331b89f171635df4e227c643412efc5addebc3095b63319d35
cross-model-review: "none run"
single-run-completable: true
frontloaded-decisions: 5
cheap-to-change-tags: 0
---
Harm. On 21 December 2026 the record held 23 approval requests and none was approved: 21 were withdrawn by us, 1 expired and 1 was superseded. The record does not show how many failed for lack of a button.
Smallest change. Put one Approve button on the card for an everyday tool request and post that card in the conversation that asked. Today that means opening, updating or merging a pull request on our own repository.
Left out. Every other request keeps its present path unchanged. The identity check the owner asked for on sensitive requests is not part of this change.

# One Approve button in Telegram for everyday tool requests

## The owner's word

On 2 December 2026 the owner asked for one card format on every surface, with Telegram always available. The agent proposed levels the same day, in message 153097. It says:

> "Everyday (one tap, on any surface, Telegram included). Approving work, plans, merges, restarts, and pairing an agent or a machine."

It lists as "Sensitive (the same card, plus one identity check)":

> - "giving a person, agent or machine lasting access to your private conversations or data"
> - "spending above your standing budget"
> - "sending private information outside your own agents"
> - "deleting something that cannot be brought back"
> - "revealing or moving a password or key"

It adds: "Everything else goes back to one tap." A second message asked the owner to reply "agreed" or name a change. The owner answered in message 153102: "agreed. what are the next steps here? The full, iterative 80/20 audit? Or the comparison with existing Projects/efforts?"

This is the owner's agreement to the levels. It is not an approval of this specification's text. It came after the owner's approval of `trust-journey.md` on 15 November, which that file records as "telegram 142440".

On 21 December the owner also asked to "get rid of this annoying additional bot" (message 158311). That is why the card moves from the bot's private chat to the normal conversation. It is not the basis for counting a tap.

## What this amends

`trust-journey.md` is not edited, because its approval binds its exact text. For everyday tool requests only, this specification amends the sentence of decision 5 under "What counts":

> "The approving person's reply `approve <code>` in their 1:1 direct conversation on a configured adapter whose sender id the platform authenticates: a Telegram private chat whose chat id equals that person's Telegram user id (never a topic id), or a Slack DM from that person's id in the configured workspace."

Section 2 also requires a typed reply. For the same requests, this specification amends its opening sentence on the yes, "is the person's platform reply to that ask message under decision 5's ingress rule, in the form the ask shows: `approve <code>` for one action", and its rule that "An action touching a floor item needs the full decision-5 approval (code and acceptance)."

For those requests, a tap that passes every check below counts as well as the typed reply. The button carries the request's bound code and the server matches it, so the code requirement is met without typing. Acceptance is still required. The sentence "PIN and phone taps on the card are recorded as signals and admit nothing." stands unchanged: this tap is a Telegram account event, not a PIN or phone signal. For every other request, all of these rules stand unchanged.

## Frontloaded Decisions

1. **Which requests get a button.** A fixed list names three actions: opening, updating or merging a pull request on `JKHeadley/instar`. The request must hold one tool action. An update or a merge must name exactly one pull request by a clear number. The server derives the effect and target from the recorded request, never from the tool's label alone, and checks them when it sends the card, when a tap arrives and again at consumption. A new entry in the effect table (`src/data/effect-kinds.ts`) is not eligible by itself. This change does not alter when a request asks: the table marks a merge as irreversible, and each merge asks, as it does today. A tap approves that one action and creates no standing permission. All existing stronger checks stay.
2. **Which requests do not.** The path is unchanged for everything else: a delete, a sign-in, a trust grant or other standing right, a setting change, a grouped ask, a sensitive or protected effect, an unknown target and another repository. Every Threadline message stays typed, because the table cannot tell the owner's own agents from others. A pull request description card, which shows the text's differences, never gets a button. A description sent as an ordinary single update does. When a single tool request gets no button for these reasons, the server logs the tool's name and never its input. The log shows gaps in the table, and it also counts a listed action on another repository.
3. **The switch.** `trustJourney.telegramApproveTap` is on by default. Migration adds `true` only when the setting is missing and keeps an existing `false`. When it is off, no button is sent, and a tap answers "This button is not turned on. Send approve and the code to me in our private chat instead." and counts for nothing. The server reads the switch when it starts, so a change takes effect at the next restart.
4. **The typed reply stays, on a private card.** For a request whose card is in a topic, the owner can send `approve <code>` in the private chat. That message only requests a card and cannot approve. The server checks that the sender is the owner and the request is open, then sends the ordinary typed card. The new card replaces the topic card only after it is delivered, and only if the topic card is still current. If the move fails, the topic card keeps working. If it succeeds, the old button is invalid. A repeat reuses the private card. Approval needs a reply to that card with the code it shows.
5. **The acceptance stays typed.** A tap needs the owner's current acceptance for Telegram and can never record one.

## The card and the tap

**Where the card goes.** The server posts it in the Telegram topic of the session that asked, or in the agent's general topic when there is none. If the send fails, today's typed card goes to the owner's private chat without a button. A request that goes to an accepted phone or Mac still goes there.

**What it says.** It gives Change A's plain sentence, such as "Merge pull request #12 on JKHeadley/instar.", with the matching code, expiry, disclosure and one Approve button. It says: "A typed reply here approves nothing. To type it instead, send approve CODE in your private chat with me and reply to the card I send there." The real code stands in place of CODE. Everyone in the group can read the card and the result. They see only the kind of action, the pull request number, the repository and a code that works for nobody but the owner. No title, text or other input is shown there; the raw input stays on the dashboard. Every card, and every message that an approval was made, also carries the present notice: "approved from your account, which your agent can also use; this does not prove who approved".

**When a tap counts.** All of these must hold:

- The switch is on and the recorded request still qualifies under decision 1.
- Telegram names the sender as the approving person's own user id, and the sender is not a bot.
- The recorded card was sent with a button. The chat id, topic id and message id are those of that card, and the button's code (`tj:a:<code>`) is that request's code.
- The request is open, unexpired and unchanged, and the owner's acceptance is current at consumption and is the same one the tap was first judged against.
- The tap came from the server's own Telegram poll, or from a forward verified as the lifeline's own. An internal replay, a bypassed check, a `server-self` forward or `senderTrusted` alone never counts.
- The Telegram callback id has not been used.

The server makes every check before it writes an approval receipt or claims the request. A tap by anyone else is answered "Only the owner can approve this." and leaves the request open with its card and code unchanged. A tap that reaches a machine not handling approvals is answered there and approves nothing.

**The lifeline must be new too.** A forwarded tap needs its chat type and topic, which only the new lifeline sends. The ordinary install restarts it. Until then a tap is answered "I could not read this tap completely, so nothing was approved. Typing still works: send approve and the code to me in our private chat."

**What a counting tap does.** It shares one atomic claim with the typed reply, so a tap and a reply together approve once. While an approval is still being recorded, another answer gets "I am still processing this request." The server says that a request was already approved only when that is recorded. The server's replies go to the card's own chat and topic. A failed threaded reply is sent there without the thread and does not cancel the tap.

**What is recorded.** The server logs every tap it judges, with the result. A counting tap also writes a receipt with the sender, chat, topic, card message and callback ids, and the approval points to it.

## The limit

An agent on this machine could forge a tap, exactly as it could forge a typed reply. A tap does not prove who pressed it. It is given no more weight than the typed reply. The first acceptance message sent with the switch on, and the first card with a button, say: "A tap on Approve counts the same as a typed reply. My agent can use this Telegram account, so it could also make a tap, just as it could type a reply."

The typed reply is not the identity check the owner asked for on sensitive requests. This change does not add that check.

## Departures from earlier documents

- `telegram-button-approval.md` found that a Telegram tap cannot prove the operator's own hand, and it built no approval button. Its rule keeps an act such as a merge on the dashboard. This change accepts the finding and departs from that rule for the everyday requests above, on the owner's agreement of 2 December. The rule stands for every other button.
- `telegram-card-approval-buttons.md` records a finding of 3 December that a tap forwarded through the lifeline does not prove the human owner. That finding stands. A tap here carries account-level consent only. Decision 5 already counts the direct poll and the verified lifeline for an account reply, and this change counts the same two paths for these single everyday requests.

## Decision points touched

- invariant (basis: enumerable-domain | evidence: The eligible actions are a fixed list of three on one repository, checked against the recorded effect at sending and at consumption. Anything else gets no button.)
- invariant (basis: external-constraint | evidence: Telegram supplies the sender, chat, topic, message and callback ids. A missing or different value approves nothing.)
- judgment-candidate (owner decision). The owner decides whether to approve. The plain sentence, the matching code and the exact request on the dashboard inform that choice.

## Verification

Tests must show each of these:

1. Opening, updating and merging a pull request on our repository each post one plain card with one button in the right topic, including the general topic and an issues group topic. The record keeps the exact input and hash.
2. Every request in decision 2, an update or merge without exactly one number and an unreadable record get no button, and a forged tap for one approves nothing. This includes a listed action with an excluded effect. A record changed after sending is refused. The tool's name is logged.
3. The owner's tap approves once through the poll and once through the lifeline. A changed input or a second call is not admitted.
4. Another person's tap writes no receipt, and the owner's tap on that same card then succeeds once.
5. Each failed check above is refused, including a replaced card, a card with the same message id in another chat and a forward without a chat type.
6. Two taps, or a tap and a typed reply, approve once.
7. A failed button send, or the code sent in the private chat, produces the private typed card. Only a reply to that card with its code approves. A failed move leaves the topic button working, a repeat reuses the private card, and a tap during the move approves at most once.
8. With the switch off, no button or limit sentence is sent, an old button gives the fixed answer, and the typed reply works. Migration keeps an existing `false`.

## Rollback

Set the switch to `false` and restart the server. A card already in a topic stays open: its button approves nothing, and sending its code in the private chat brings the typed card. If the code is reverted, an older server cannot read a topic card's record and treats that request as closed. The agent must ask again. Another machine on the older version does the same if it takes over approvals.

## Maturation plan

- **test-agent-live:** Run the tests above on a throwaway agent with an owner and a second person in a demo Telegram group.
- **dev-agent-live:** After installation on Echo, the owner approves one real pull request request by tap, and the record shows its receipt.
- **fleet:** The switch arrives on with the normal release. The list names only our own repository, so other agents see no button unless they work on it.
- **graduation criterion:** One real tap approved once with a complete receipt, and no approval from a tap that failed a check.
- **dark-window:** None. The button is live on an agent only after installation there.

## Open questions

None.

## Related work

```related-work-json
{
  "observedAt": "2026-12-22T23:41:28Z",
  "paths": [
    "src/core/trustJourney/AccountPathService.ts",
    "src/core/trustJourney/accountPath.ts",
    "src/core/trustJourney/TrustJourneyRuntime.ts",
    "src/core/trustJourney/TrustJourneyStore.ts",
    "src/messaging/TelegramAdapter.ts",
    "src/lifeline/TelegramLifeline.ts"
  ],
  "keywords": [
    "approval card",
    "trust journey",
    "telegram tap"
  ],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "limit": "The live project list was not read. This row relies on the Change A specification.",
      "evidence": "Change A records One Decision Card as the project covering approval delivery.",
      "locator": "repo:docs/specs/approval-card-change-a.md",
      "matchCount": 1,
      "matches": [
        {
          "ref": "One Decision Card",
          "decision": "extend",
          "reason": "Add one button to its existing plain card."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "The registry was not read. No network was used for this draft.",
      "evidence": "No match is known, and none is ruled out.",
      "locator": "evidence:project-registry-not-read-20261222",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "partial",
      "limit": "Local tree at 003fec91, searched by file name and by the terms above.",
      "evidence": "Five specifications govern the card, the approval path or Telegram buttons.",
      "locator": "repo:docs/specs/trust-journey.md",
      "matchCount": 5,
      "matches": [
        {
          "ref": "trust-journey",
          "decision": "extend",
          "reason": "Amend decision 5 for everyday tool requests without editing its approved text."
        },
        {
          "ref": "approval-card-change-a",
          "decision": "extend",
          "reason": "Reuse its plain sentence, matching code and dashboard details."
        },
        {
          "ref": "telegram-button-approval",
          "decision": "set-aside",
          "reason": "Depart from its rule for everyday requests only and keep its finding about proof."
        },
        {
          "ref": "telegram-card-approval-buttons",
          "decision": "set-aside",
          "reason": "It covers Work Board cards that link to the app. Its ruling on forwarded taps is named as a departure."
        },
        {
          "ref": "mobile-pairing-approve",
          "decision": "reuse",
          "reason": "Follow its verified owner tap."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "GitHub was not queried. No network was used for this draft.",
      "evidence": "No match is known, and none is ruled out.",
      "locator": "evidence:open-prs-not-read-20261222",
      "matchCount": 0,
      "matches": []
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "limit": "Local history through 003fec91 for the listed paths only.",
      "evidence": "Four commits in the preceding 48 hours touched the listed files.",
      "locator": "repo:003fec91",
      "matchCount": 4,
      "matches": [
        {
          "ref": "#4954",
          "decision": "extend",
          "reason": "Change A supplies the card this change builds on."
        },
        {
          "ref": "#4969",
          "decision": "set-aside",
          "reason": "It recognizes personal schedule creation, which has no button here."
        },
        {
          "ref": "#4947",
          "decision": "set-aside",
          "reason": "It allows personal schedule creation under the default policy."
        },
        {
          "ref": "#4911",
          "decision": "set-aside",
          "reason": "It concerns Chief of Staff done items, not approval cards."
        }
      ]
    }
  }
}
```
