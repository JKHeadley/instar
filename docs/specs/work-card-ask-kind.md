---
title: "Work Board: Approve, and don't ask me again about this kind"
slug: work-card-ask-kind
author: echo
parent-principle: "The User Experience Is the Product — Reachability, Responsiveness, and Coherence Are Sacred"
eli16-overview: docs/specs/work-card-ask-kind.eli16.md
origin: "A direct request of the owner: a button to approve and not be asked again."
amends:
  - "docs/specs/work-front-doors.md (section 6: what an agent reads before it raises a card gets a second kind of entry)"
lessons-engaged:
  - "Signal vs. Authority (the wish is read by agents before they ask; no approval, release or policy reads it)"
  - "Cross-Machine Coherence (stored in the approval record that already replicates; an older build keeps card and approval)"
  - "Structure > Willpower (the server decides where the choice exists and refuses it everywhere else)"
related-work-review-sha256: 0975309aacff28e38db0f09d62711412427870a56f28ce4ff2fe24a37e01cacc
single-run-completable: true
---

# Work Board: Approve, and don't ask me again about this kind

## What it is

When an agent opens a card it may name the **kind** of question in one short line, `askKind`, for example "restarting
our own machines". On the Work page the owner then sees that phrase under Approve, can change it, and can press
"Approve, and don't ask me again about this kind". The approval is given for this one card, as always. The phrase is
recorded with it, and agents read it before they open the next card.

It is a wish about questions. It gives no permission: every card that needs an approval or a decision is still written
and still waits for it, and no rule that releases work reads the phrase. Agents leave out only separate questions.

## Rules

1. **The phrase** is one trimmed line of 3 to 80 characters. It names a kind, not a case. The agent sets it when it
   writes the card and cannot change it later. It is not part of the card's material hash.
2. **The tap** is the ordinary approve tap with two more fields: `askKindShown`, the phrase the owner saw, and
   `stopAskingAbout`, the phrase as chosen. It is bound to the same PIN, card, title and material hash as the approval.
   If the phrase shown is not the one on the card, the server answers `stale-card`. If the chosen phrase is empty or
   too long, it answers `ask-kind-invalid`. In both cases nothing is recorded, the approval included.
3. **Where it exists.** The server offers it only when all of this holds: the agent opened the card; the card waits for
   approval now; the agent carries it; it sends nothing outside the team and spends nothing; nobody but the owner asked
   for it; its `act` is `work`, `plan`, `merge` or `restart`; it is not a phone-only card, not one of the Chief of Staff,
   and carries no bound decision. A card without `act` has an unclear scope and does not offer it. A tap that sends the
   phrase for any other card is refused with `ask-kind-not-offered`. A phrase already in force on another card is not
   offered a second time (spaces and capitals do not count), so there is one place to take it back.
4. **Only the PIN on the Work page records it.** A phone tap that carries the fields is refused by name, because the
   line the phone signs does not cover them. A phone or a Telegram button that does not know the choice approves
   exactly as before.
5. **Taking it back.** "Withdraw approval" ends the phrase together with the approval. On a finished or closed card,
   where withdrawing would open the card again, the button is "Ask me about this kind again" (`ask-again`, naming the
   approval that carries the phrase): it ends the phrase and changes nothing else. A new phrase on the same card
   replaces the old one, and removing the card for good ends it. An approval without a phrase, for example from a phone
   after the card was edited, leaves it standing, because a phone or a Telegram button cannot express that choice.
   If another card still carries the same phrase, for example because the owner typed it there, the page names that card
   before and after the tap and does not say that the wish has ended. The card's history shows the tap in its own words.
   Only the owner and the agent get that title. Another reader of this card may have no access to the other one.
   The confirm step takes the place of the opened card, so the answer to a tap (what was recorded, that the wish was not
   recorded, or why it was refused) is shown in the console's message line at the foot of the page.
6. **What agents read.** `GET /work-board/lessons` and the answer to a new card carry `stopAsking`, next to `lessons`:
   the phrase as a value of its own, who said it and when, the card, and one fixed sentence on what it does not mean.
   The list is derived on every read, so a phrase that was taken back is gone from it at once.

## Several machines

Nothing new is stored: the phrase stands in the approval record. A machine on an older build drops the two fields it
does not know and keeps the card, its hash and the approval. Taking the phrase back is stored as a release that names
the approval; an older build reads it as the release of a hold that does not exist, so nothing changes there and a
finished card stays finished.

## Limits

- Agents read the list; no code stops an agent from asking again. A refusal could hold back a decision that is needed.
- The iPhone app shows its ordinary Approve button. The choice exists on the Work page.

## Tests

`tests/unit/work-card-ask-kind.test.ts`, `tests/unit/console-work-ask-kind.test.ts`,
`tests/integration/work-board-routes.test.ts`, `tests/e2e/work-card-closeout-alive.test.ts`.

## Related work

```related-work-json
{
  "observedAt": "2026-12-26T18:01:00Z",
  "paths": [
    "src/core/WorkCardStore.ts",
    "src/core/WorkBoardService.ts",
    "src/core/workBoardViews.ts",
    "src/server/workBoardRoutes.ts",
    "src/server/mobilePermissionsRoutes.ts",
    "dashboard/console/work.js",
    "dashboard/console/work-model.js"
  ],
  "keywords": [
    "ask again",
    "not important",
    "lessons",
    "askKind",
    "standing authorization"
  ],
  "mergedLookbackHours": 336,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "The live Work list was searched by title and purpose. No row matches.",
      "locator": "evidence:work-projects-read-20261226",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "Specifications were searched by file name and by the terms above.",
      "locator": "repo:docs/specs/work-front-doors.md",
      "limit": "File names and the terms above, in the tree this change starts from.",
      "matchCount": 3,
      "matches": [
        {
          "ref": "work-front-doors",
          "decision": "extend",
          "reason": "Its list of what an agent reads before it opens a card gets a second kind of entry."
        },
        {
          "ref": "mobile-native-permissions",
          "decision": "reuse",
          "reason": "The line a phone signs stays as it is, so the phone cannot record the wish."
        },
        {
          "ref": "agent-work-cards-default",
          "decision": "reuse",
          "reason": "It says when a card is written. The wish does not change that."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "The one open pull request was read by title and by changed file.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#5338",
          "decision": "set-aside",
          "reason": "It changes the list of projects and the Devices page, not the card or its approval."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "The commits of the last 14 days that changed a listed file were read by title. The ones nearest to this change are listed.",
      "locator": "https://github.com/JKHeadley/instar/commits/main",
      "limit": "Titles, not every changed line.",
      "matchCount": 3,
      "matches": [
        {
          "ref": "#5332",
          "decision": "reuse",
          "reason": "A card asks only for what can and must be done. This change keeps that rule."
        },
        {
          "ref": "#5258",
          "decision": "reuse",
          "reason": "A card is answered with Yes in the ordinary way; the second button stands beside it."
        },
        {
          "ref": "#5171",
          "decision": "set-aside",
          "reason": "Buttons under a message approve one card. They cannot express the wish and stay as they are."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "The project registry was searched by title.",
      "locator": "evidence:projects-read-20261226",
      "matchCount": 2,
      "matches": [
        {
          "ref": "one-decision-card",
          "decision": "extend",
          "reason": "It owns the words and the form of a card and gave the scope of this one."
        },
        {
          "ref": "needs-you-only-real-asks",
          "decision": "reuse",
          "reason": "It keeps questions that nobody needs away from the owner. The wish serves the same aim."
        }
      ]
    }
  }
}
```

## Way back

Revert the change. Records already written stay valid; the two fields are then ignored.
