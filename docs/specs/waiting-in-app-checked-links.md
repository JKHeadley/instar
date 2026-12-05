---
title: "A message that says something waits for the person elsewhere carries that item's link, and the link is checked to open it"
slug: waiting-in-app-checked-links
eli16-overview: waiting-in-app-checked-links.eli16.md
parent-principle: "Agent Proposes, Operator Approves"
author: echo
created: 2026-12-04
topic: 153222
origin: "Justin, Telegram topic 141385, 2026-11-29. Message 151609 (10:35 PST): \"This is unacceptable and an Instar failure. You can't tell me \"waiting on an approval in your app\" and not give me a link to EXACTLY where the approval is needed. I looked in the mac app and saw nothing obvious\". Message 151622 (10:39 PST), replying to the agent's line \"My rule: I won't tell you something is waiting for you without the exact link, checked first.\": \"Thats not YOUR rule, that's an INSTAR rule\". Carried as row 5b of the One Decision Card plan (topic 153222)."
tier: 2
approved: true
approved-by: "echo (author agent), re-applied 2026-12-04 12:58 PST after re-tagging with write-convergence-tag.mjs. The body changed since the 20:32Z convergence only by tracked markers and generated registry excerpts (CMT-2743, CMT-2745, CMT-2746, the last replacing CMT-2744 whose fixed count contradicted Frontloaded Decision 9). A fresh reviewer subagent checked that delta. Original basis: after reading docs/specs/reports/waiting-in-app-checked-links-convergence.md; non-constitution refinement of an advisory rule under the ratified clause, self-approval per spec-converge"
review-convergence: "2026-12-04T20:58:28.868Z"
review-iterations: 6
review-completed-at: "2026-12-04T20:58:28.868Z"
review-report: "docs/specs/reports/waiting-in-app-checked-links-convergence.md"
related-work-review-sha256: 7c66f7139ce08bfe73007e4a5bff1d8fabc28abadadbaf22d98db39fbbf26b78
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 10
cheap-to-change-tags: 0
contested-then-cleared: 1
---

# A message that says something waits for the person elsewhere carries that item's link, checked

## Problem statement

On 29 November an agent told Justin an approval was "waiting in your app". It gave no link, and no card existed: the external-operation gate had refused a send and said "waiting", and the agent repeated it. Justin looked in the Mac app and found nothing. He named it an Instar failure and an Instar rule (151609, 151622), not one agent's habit.

The standard "Every reference to a waiting ask carries the ask" (`docs/specs/waiting-on-you-links.md`, enforced by the advisory tone-gate rule `B26_WAITING_ASK_UNLINKED`) already exists. It has two gaps that this incident falls through:

1. **First mentions pass.** B26 passes "a genuinely NEW ask for the first time", leaving it to the instruction-only clause "Every ask carries its links". But "it's waiting in your app" is usually the FIRST thing the person hears about that item. The ask itself lives somewhere else (a card, Needs you, a document), and the message is only a pointer to it. Nothing checks that pointer.
2. **A link is not checked against what it points at.** For an own-console card link, B26's facts say only whether the card is on the board and its title. A link to a card that is already done, archived or with the agent passes as well as a link to a card that is really waiting on the person. A message that says "waiting on you" over a card that is not waiting on the person is a false claim with a link attached.

## Design

The ratified clause already says the obligation holds "in any message and not only the first one" (`docs/STANDARDS-REGISTRY.md`, *Every reference to a waiting ask carries the ask*). Its enforcement, B26, exempted first mentions. This change brings B26 in line with the ratified text, read together with its sibling clause *Every ask carries its links* ("a working link to each item … An authority grant links to its Approve/Decline page"). Basis for each choice that goes beyond the original-message-or-card wording: (a) a decision document or approval page is "the item" under the sibling clause, so linking it satisfies the obligation; (b) for a gate-held operation, the clause's own part (2) requires "the exact reply that settles it", and the sibling clause requires "a working link to each item"; a hand-made card whose Approve releases nothing settles nothing, so linking it cannot meet part (2), and the gate's own approval item is the item to link. The clause's make-a-card fallback still applies to ordinary asks whose original message cannot be found. Grading uses this reading, which the rule text and the awareness entry state. The registry text needs no edit; if the owner wants these readings written into the clause itself, that is a separate ratification and not a precondition for this change.

### 1. The rule covers pointers, first time or not

`B26_WAITING_ASK_RULE` changes in four places (all in `src/core/MessagingToneGate.ts`):

- **Fire condition (1) becomes two branches.** (1a), unchanged: the message refers to something the agent is waiting on the person for that was first asked EARLIER. (1b), new: the message tells the person that an item is waiting for them, or needs them, in ANOTHER place (the app, Needs you, the Work Board, a card, a document, an approval page, the dashboard, another conversation), whether or not this is the first mention. Condition (2) (missing link or missing restatement) applies to both branches.
- **The under-fire sentence is limited to (1a).** "When unsure whether the candidate refers to an EARLIER ask, do not fire" stays for (1a). For (1b) the judge asks only whether the message says an item waits for the person elsewhere; when unsure of THAT, it does not fire.
- **The link for a pointer is a link that opens the place where the person can act on that exact item, of any kind.** A link to the original message satisfies a pointer only when that message itself carries the full ask and its settling reply; an original message that itself only says "approve it in the app" is a pointer too, not the place to act. The sentence (in `renderWaitingAskSection`'s link-counts text, `MessagingToneGate.ts`) "An 'other' link (a pull request, a document, a dashboard page) is not a link to the ask" becomes: "A link of kind `other` is not a link to the ask unless it opens the item itself (the decision document, the approval page, or a pull request when the ask is that pull request's own review); a general page or a list (the app home, the board, Needs you) is not the item, and neither is a pull request that only relates to the ask." A restatement is still required (no length limit; the judge reads it for plainness).
- **The pass for a new ask is narrowed.** A first-time ask made in full IN the message (the question and its settling reply are here) still passes. That message may also say the same request shows in the app; that mention is not a pointer needing its own link, because the person can answer from the message itself. The pass is judged per ask, not per message: an app mention that refers to the same decision asked in full passes; an app mention of a different, separate decision in the same message is its own pointer and needs that item's link.

The rule's suggestion text (what the agent is told on a hand-back) gains four lines (the settling-action line, the gate-held line, the chat-only-card line and the another-person's-card line), each pinned in the B26 unit test:
- **The settling action is whatever the receiving system accepts.** The restatement's "exact reply that settles it" is the decision plus the action that settles it: a chat reply only where a chat reply is consumed (an ordinary question to the agent), and otherwise the exact step ("open the request and tap Approve"). B26 has no fact saying which action a given gate accepts (PR 3645's delivery result names where an approval went, `available-in-app`, but not whether chat is accepted, and serializes no id), and one operation may accept both a page tap and a chat reply. So this is suggestion text, not a fire condition: the hand-back for a pointer tells the agent to name the settling action the receiving system accepts. It becomes a fire condition only when an operation-specific accepted-action fact exists, or when the message contradicts itself ("it can only be approved in the app" and "reply yes here to release it"). Adding an accepted-action fact per operation is carried with the non-card item facts (CMT-2743).
- **For an operation a safety gate is holding:** link the gate's own approval item if it has one. If it has none, do not make a separate card (approving it would release nothing). Ask the decision in this message only when the gate accepts a chat reply from that person for that operation; such a reply counts only from the person the message is addressed to, in this conversation, and only for the operation named, granting nothing wider. If the item exists but cannot be linked (for example an approval delivered only to the paired phone, which serializes no id a link could carry), say exactly where it is and how it is settled, and override with that reason. Otherwise tell the person plainly that the request did not reach them. In both cases report the missing approval item or link to the gate's owner as a bug.
- **For a card whose ask was made only in chat:** link the item that IS waiting, record the question on the card so it waits there, or stop saying it waits.
- **Never link or restate another person's card to someone who cannot open it.** Link the item waiting on THIS recipient, or stop saying it waits.

Judged by meaning, as B26 already is (*Intelligent Prompts — An LLM Gate Must Not String-Match*): "it's in your queue", "check the app for my request" and "approve it when you get a sec, it's on the board" are the same pointer.

The incident's case: no card existed, so no item link could be attached, and the message is handed back. The agent either links the real item or asks the decision in the chat with the settling reply. This holds with or without open PR 3645 (which stops the external-operation gate from saying "waiting" for a request that never reached the person); the "no item existed" test below covers it without 3645.

### 2. A card link is checked against the card it opens

B26's card facts gain one deterministic field per own-console card link, `waitingOn: 'owner' | 'someone-else' | 'nobody'`, from a new read-only method `WorkBoardService.ownerWaitingState(v: CardView, ownerStartDecision?)`. It takes the `CardView` the route already fetched, so `view()` runs once per card. Its mapping, which the unit test pins value by value:

| Card | `waitingOn` |
|---|---|
| removed (`v.card.redacted`) | `'nobody'`, rendered `{ cardId, removed: true, waitingOn: 'nobody' }` with NO title (a removed card's text is hidden from every read, `cardJson`) |
| agent-internal (`isAgentInternalCard`) | `'nobody'` (never on the owner's list; `boardJson` skips it) |
| not yet created (`!v.card.created`; the console's card route returns not-found for it, `workBoardRoutes.ts:274`) | rendered like a card not found: "not available at this link: not the ask" |
| owner lane `waiting-on-you` (this includes a non-internal `not-started` card: `deriveStatus` gives `not-started` only to an agent-carried card, and `laneFor`'s agent-carrier branch puts one awaiting the owner's start approval in `waiting-on-you`) | `'owner'` |
| owner lane `waiting-on-others` | `'someone-else'` |
| owner lane `done`, `archived` or `with-agent` (including an agent-carried card that is `held`, `parked`, `quiet` or `unknown`, which the owner's board also shows with the agent) | `'nobody'` |

The owner lane is `this.lane(v, { isOwner: true, personKey: ownerPersonKey }, ownerStartDecision)`, the same call `waitingOnOwnerCount()` makes. The count itself is NOT changed (it keeps its own loop and counts lane `waiting-on-you`, including uncreated folds it counts today), so the soft budget and Home are unaffected. The unit test pins: for every `CardStatus` and both carrier kinds (including a non-internal `not-started` card and an uncreated fold), `'owner'` holds exactly when the card is created, not internal, not removed and its lane is `waiting-on-you`; and the count, unchanged, equals the number of folds whose lane is `waiting-on-you` (uncreated folds included, as today). No production caller passes `ownerStartDecision` today; a route-level test pins that `gatherWaitingAskFacts` passes the same value the owner's board view passes, so a later caller that wires it into the board but not here fails.

- **How the judge uses it.** Only `'nobody'` is a ground to fire: when the message says an item waits on the person and any card link offered for that item reads `'nobody'`, the claim is untrue whatever other links it carries (a link to the original message shows what was asked, not that it is still open). `'owner'` and `'someone-else'` never fire on their own and are never positive evidence for a claim about a particular recipient. Both strings in `renderWaitingAskSection` change with it: the HOW TO USE line that today says "a card is not on the board, that link is not a link to the ask" is rewritten to use `waitingOn` and the not-found rule below.
- **Own console.** `ownConsole` is `origin === askConsoleOrigin().origin`; a `'pending'` or stale quick-tunnel origin gives `false`, which renders UNCONFIRMED and never fires.
- **Card not found.** One distinction holds throughout: a completed lookup that finds no card (absent or uncreated here) is a confirmed local miss; a lookup that was skipped (budget, cold index) is unknown. A card link on this agent's own console origin whose lookup is a confirmed miss renders "not available at this link: not the ask" and fires in both branches, even when the message also carries another valid link for the same ask (the link in the message opens nothing, and the person may tap that one); the hand-back says to remove or replace it. An unknown lookup reads UNCONFIRMED and never fires. The link opens this machine's console, and the console's card route (`GET /work-board/cards/:id`, `workBoardRoutes.ts`) reads only this machine's board and never fetches from a peer; so even when the card exists on another machine, the person who taps this link sees nothing, which is the 29 November experience. The hand-back wording distinguishes the two cases for the agent: "this machine cannot show that card yet; link it from the machine that holds it, or wait until it arrives here" when another registered, unrevoked machine exists, and "no such card" when none does. Card ids are random, so a made-up `wc_` link is caught either way.
- **Permanent agent links to a card.** A permanent agent link whose target is a card (`https://instar.sh/a#v=1&…&t=card&r=wc_…`, added by PR 3788, which is open; on main `parseAgentLink` rejects `t=card`, so this part lands after 3788 merges <!-- tracked: CMT-2745 -->, and until then such links stay counted as `other`; when it lands `counts.card` rises with them) opens the card and counts as a card link to the ask: `classifyAskLinks` (`src/core/messageLinks.ts`) decodes it with the existing shared decoder `parseAgentLink` (`src/core/AgentLinks.ts`, which PR 3788's console control also relies on; no new parsing) and, when its target is `card`, adds it to `cardRefs` with `ownConsole: false`, so its state is not looked up here and it renders UNCONFIRMED, never "not available". A classifier unit test pins both a permanent card link (card link, UNCONFIRMED) and a permanent link of another target (not a card link).
- **No disk read inside the review.** `ownerWaitingState` is called only when the project-app index is warm (a new read-only accessor `ProjectAppCustomSource.isIndexed()`, true when the memoised `idx` is set, `ProjectAppCustomSource.ts:209`). On a cold index, card rows are still looked up (`view()` reads an in-memory fold) but carry no `waitingOn` and render "who it waits on is not known here: UNCONFIRMED", counted as `notChecked`; the index is kept warm on every machine, not only the lead: the work-card commit observer that calls `_projectAppCustom.invalidate()` (`server.ts`, own and peer commits) also schedules one coalesced warm (`setImmediate(() => index())` behind a pending flag, like `settlePending`), because on a standby `settle()` returns before touching the index and a card created just before its pointer would otherwise always read cold. As a backstop, the index is also warmed from the review-completion path (after the tone-gate verdict resolves or the review fails, never during fact gathering), through one coalesced warm request so concurrent reviews start at most one rebuild; the next review has it. If no project-app source is wired, it counts as warm (`isStoppedAppCard` already returns false without a read). The `isIndexed()` check and every `ownerWaitingState` call for one review run in one synchronous block, with no `await` between cards. Tests: on a standby, a review right after a card commit sees a warm index; a test holds the verdict pending and asserts no rebuild has run, then resolves it and asserts exactly one rebuild for two concurrent cold reviews. The card work is therefore in-memory and bounded by the evidence budget, and the 750 ms allowance stays a real bound.
- **Cost, without a new limit.** Card links are looked up in the order they appear, and lookup stops once the rows already rendered fill the parent spec's existing 16,384-character evidence budget; the rest are reported in the existing "N further links not listed" line as UNCONFIRMED. `view()` reads a fold already in memory. `lane()` calls `isStoppedAppCard`, which reads the project-app index; on a cold cache (after any project-app write) that would load app records and check revision chunks on disk, which is why the review only calls it when the index is warm (above). The card rows are computed BEFORE the Telegram log lookup is awaited, so card facts no longer depend on how fast the log read is, and no card work runs after the 750 ms snapshot is taken.
- **Symbol and state (Verify the State, Not Its Symbol).** The SYMBOL is two facts: the link's origin is the phone-openable console origin (B26 already classes `localhost` links as `localOnly`, which never counts), and the board derives who the card waits on. The STATE the person cares about is that tapping the link opens that item, ready to act. The gap: the console route could be broken in a release, or the person's device not signed in. The route is covered by the console's tests and the live proof below (which taps the link inside the Mac app's conversation, Justin's surface); sign-in is the console's PIN or the paired app. No page is loaded inside the review; the B22 practice of loading a referred page before sending is unchanged (B22 checks that a referred page has a link, its on-screen words and the agent's own load; it says nothing about whether the item behind it is still open). An agent can still link some other card that is waiting; the only defence is the judge reading the card title, which catches a title that plainly shows a different matter.
- **Scope.** Only Work Board card links are state-checked. A link to an approval page, a decision document or another Needs-you item counts as an item link for the pointer clause, but whether that item is still open is not checked here (see *Work carried outside this change*).
- **Order inside the evidence budget.** Card rows for links in the candidate are rendered before message-log rows, so a cut drops log rows first and the card behind the claimed item is the last evidence to go. The 750 ms allowance and 16,384-character budget are the parent's, derived and contested there; this change adds no new cutoff. UNCONFIRMED is shown to the judge as unknown, never as waiting; passing on it is the advisory floor's chosen under-fire, because firing on unknown would hand back true messages whenever replication lags, and the count below makes a persistent gap visible.
- **Where the budget is counted.** Gather and render share one exported card-row serialiser and `B26_LINKED_TEXT_BUDGET_CHARS`. `gatherWaitingAskFacts` adds up serialised row lengths as it looks cards up; a card link it does not look up is passed as `{ cardId, notLookedUp: true }`, and `renderWaitingAskSection` counts it in the existing "further links not listed" line without spending budget on it. A found card that carries no `waitingOn` renders with the note "who it waits on is not known here: UNCONFIRMED", never as a bare confirmed card.
- **Machine check.** "Another registered machine" means an entry of `getActiveMachines()` whose id differs from this machine's `loadIdentity().machineId`, read through `ctx.coordinator?.managers?.identityManager`. If that manager is absent or the read throws, the hand-back uses the peer wording (the card may be elsewhere); the rendering stays "not available at this link" either way, because it depends only on this machine's console.
- **Measured.** Each B26 decision row records how many card links were not looked up because the budget was full, and how many read "not available at this link", so a persistent gap shows up as a count, not as clean passes. Both counts come from one pure function over `waitingAsk.cards` (`b26CardCounts`), called by the renderer and by `buildToneDecisionContext`, which records them in a new decision-context field `waitingAskCardCounts: { notLookedUp, notAvailable, notChecked }`, present only when `waitingAsk.cards` is defined (B26 rendered); a decision row that did not render B26 stays byte-identical, pinned by a test.

### 3. What does not change

- B26 stays advisory (comply, or override with a reason), under the same switch `toneGate.waitingAskLinks.enabled` and the same feature ladder `toneGate.waitingAskLinks`.
- B26 reviews only live-session replies from callers that can react to a nudge. Pointers sent by queued redrives, jobs and code-built notices stay outside its reach, as in the parent spec (code-built reminders: CMT-1422, fb-e3a446af-c59).
- Open PR 3831 (repeat-miss escalation for ask links) is fed by explicit reviewer calls to its own route, not by B26 hand-backs. There is no coupling; both PRs touch `routes.ts`, so only a textual rebase is expected.
- The 750 ms facts allowance and the 16,384-character evidence budget are the parent spec's, contested and kept there. A row the budget cuts is already reported to the judge as cut and reads UNCONFIRMED, never `'nobody'`.
- **Fleet reach (User-Facing Fixes Ship Live).** The refinement applies wherever B26 runs. B26 has been live on development agents since 3 December 2026 (14 `fired` rows on Echo as of 4 December); its ladder's dev-agent rung soaks 14 days, so its fleet decision comes no earlier than 17 December 2026, under the parent spec's evidence rule. This change neither delays nor bypasses that: B26 itself is not on fleet agents yet, so there is no fleet rule for this refinement to ride on earlier, and widening an LLM gate to every agent is the parent's decision under its own evidence rule. On development agents, which include Justin's own, the fix ships live with the release that carries it. Because the parent's graduation query selects prompt ids ending `-b26`, this change amends that query to read both `-b26` and `-b26v2` and adds the v2 evidence floor in Frontloaded Decision 9. The graduation decision is tracked on the ladder's own record for `toneGate.waitingAskLinks`, owner Echo, due 17 December 2026. <!-- tracked: CMT-2746 -->
- **Grades.** The prompt-id suffix becomes `-b26v2` (`TONE_GATE_PROMPT_ID_B26_SUFFIX`), so decision-quality grades for the new rule text never mix with the old. The ladder's `fired` and `error-rate` metrics are keyed on the feature id and continue.
- **Agent awareness.** `src/data/awareness/waiting-ask-links.md`: the "The check." bullet is reworded to cover pointers (a message saying something waits for the person elsewhere, first mention or not) as well as references to earlier asks; "A first ask is not a reference to an earlier one" is replaced by the narrowed new-ask pass; the settling-action, gate-held, record-the-question and another-person's-card lines are added. Feature notes are rebuilt on every update, so no migration is needed.

## Related work

```related-work-json
{
  "observedAt": "2026-12-04T20:07:03Z",
  "paths": [
    "src/core/MessagingToneGate.ts",
    "src/server/routes.ts",
    "src/core/WorkBoardService.ts",
    "docs/specs/waiting-on-you-links.md"
  ],
  "keywords": [
    "B26",
    "waiting ask",
    "ask links",
    "tone gate",
    "waiting"
  ],
  "semanticScope": "outbound tone-gate rule B26 for references to asks waiting on the person, and card facts it reads",
  "mergedLookbackHours": 336,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects and GET /initiatives on the agent server; One Decision Card plan row 5b owns this; initiative ask-links-helper-and-review is the first-ask send helper named in the registry",
      "locator": "evidence:row5b/related-work-evidence.json",
      "matchCount": 2,
      "matches": [
        {
          "ref": "One Decision Card row 5b",
          "decision": "extend",
          "reason": "this spec is the row's deliverable"
        },
        {
          "ref": "initiative ask-links-helper-and-review",
          "decision": "set-aside",
          "reason": "builds the send helper that constructs links for first asks and a daily retrospective; this change only reviews outbound pointers, so link construction stays there"
        }
      ]
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "grep -l B26|waitingAsk docs/specs/*.md; a phrase-variant grep ('waiting in your app', 'exact link', 'link to the item/card/ask', 'in your app') over docs/specs (hits read at the hit: work-front-doors, mobile-pairing-link, conversation-effort-hierarchy-v3, BIAS-TO-ACTION, mobile-push, one-tap-unattended-repair, measurement-coverage-view; none defines a check on waiting pointers); GET /semantic/search over stored learnings (hits only on message-link launch gates); and the round-1 reviewers, who read the parent spec, the registry clause and the board and tone-gate code by meaning. No meaning-based index over the spec corpus exists to query.",
      "locator": "repo:docs/specs/waiting-on-you-links.md",
      "matchCount": 3,
      "matches": [
        {
          "ref": "docs/specs/waiting-on-you-links.md",
          "decision": "extend",
          "reason": "parent standard and B26 rule; this narrows its first-ask pass and adds one card fact"
        },
        {
          "ref": "docs/specs/sibling-machine-reach.md",
          "decision": "set-aside",
          "reason": "shares the dev-agent switch pattern only; no overlap with card facts"
        },
        {
          "ref": "docs/specs/frontier-design-review-standard.md",
          "decision": "set-aside",
          "reason": "uses B26 at its approval point; the narrowed pass keeps its linked, restated asks passing"
        }
      ],
      "limit": "no meaning-based search over docs/specs is available; word and phrase-variant search plus reviewer reading only"
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state open --search B26 / tone gate / waiting ask / ask links; plus approval delivery and first-ask construction searches ('approval request', 'available-in-app'); 'card deep link', 'card link resolve' (round 3)",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 4,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3831",
          "decision": "set-aside",
          "reason": "repeat-miss escalation for ask links is a separate layer; it touches routes.ts imports, not B26 facts or rule text"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4026",
          "decision": "set-aside",
          "reason": "tone-gate provenance replay input; no rule or fact overlap"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3645",
          "decision": "set-aside",
          "reason": "approval-request delivery repair stays upstream: it stops the gate saying 'waiting' for an undelivered request; this change reviews the outbound claim and does not depend on 3645 landing first"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3788",
          "decision": "reuse",
          "reason": "permanent card links (t=card&r=wc_) open the card in the Instar app; this change reuses its link format in classifyAskLinks and its shared test vectors, and the Mac-app proof leg uses its native card screen once merged"
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged --search 'B26|tone gate|waiting merged:>=2026-11-20'",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3592",
          "decision": "set-aside",
          "reason": "sibling-machine reach in the tone gate; separate context field"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3887",
          "decision": "reuse",
          "reason": "Needs-you owner-decision projection; the waiting test reuses the board's own owner lane that feeds it"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3708",
          "decision": "reuse",
          "reason": "agent-internal cards stay out of the owner's lists; the reused lane already honours it"
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /projects on the agent server; card-standard-audit PROJECT.md row 5b",
      "locator": "evidence:row5b/related-work-evidence.json",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

Added in round 3: merged and open PR searches for "card deep link", "replica routing", "card link resolve" and "work card link peer" (4 Dec 2026). Found: PR 3788 (open, Echo's, "Work Board card links open in the Instar app"): it makes a card link open the card screen inside the Instar app, including the Mac app, through the shared link vectors; disposition: complementary, not overlapping. This change judges whether a linked card is waiting; 3788 makes the link open in the app. The Mac-app leg of the live proof reuses 3788's card-link opening when it has merged, and the console card page in the browser otherwise; the proof matrix records these as separate rows: "native card screen" (PR 3788's link) and "browser fallback" (console page), and only the native row counts as the Mac-app pass. No cross-machine card resolver exists, and the console card route reads only the local board, which is why a card absent here is "not available at this link".

## Decision points touched

- `B26_WAITING_ASK_UNLINKED` rule text (`src/core/MessagingToneGate.ts`, `B26_WAITING_ASK_RULE`): fire condition (1) split into (1a)/(1b), under-fire sentence scoped to (1a), the `other`-link sentence, the narrowed new-ask pass, four suggestion lines — judgment-candidate: whether a message points at an item waiting elsewhere, and which links are offered for it, is judged by meaning by the tone-gate model. Floor: advisory, so the worst outcome of a wrong call is one hand-back with a recorded comply-or-override. Arbiter: the agent's recorded reaction, graded through the existing tone-gate decision-quality records (prompt id `-b26v2`).
- B26 card facts: `AskLinkedCard` gains optional `waitingOn`; removed cards render without title; a card not served at this link (absent or uncreated here) rendered "not available at this link: not the ask"; lookups bounded by the existing evidence budget. — invariant; basis: enumerable-domain; evidence: the value is a fixed mapping from the closed lane set {waiting-on-you, with-agent, waiting-on-others, done, archived} plus the removed and agent-internal flags, computed by `laneFor`; the method decides nothing and can only add or omit a fact.
- New gates, blocks or authority — invariant; basis: enumerable-domain; evidence: none is added; B26 stays advisory under its existing switch and ladder.

## Signal, state and fixed limits

- Signal vs authority: B26 remains an advisory signal; the agent's comply-or-override reaction is recorded as before.
- No new state.
- No new fixed limit: card lookups stop when the parent spec's existing 16,384-character evidence budget is full (Frontloaded Decision 7).

## Frontloaded Decisions

1. A first-time pointer to an item that lives elsewhere needs that item's link; a first-time ask made in full in the message does not, and may mention the app without a link.
2. A link to a place in general (the app home, the board, Needs you), or to a pull request that only relates to the ask, is not an item link; a link that opens the item itself (card, original message, decision document, approval page, or the pull request whose review is the ask) is, whatever its kind.
3. Who a card waits on comes from one method shared with the owner's waiting count and pinned against the owner's board lane by a test, not from a new status list.
4. Only `'nobody'` fires. `'owner'` and `'someone-else'` never fire and never prove a claim about a particular recipient. Contested in round 5 (fire on `'someone-else'` when the recipient is the owner): rejected for this change, because B26 has no reliable recipient fact; an owner's topic can include team members (`GET /team/people`), and a wrong guess would hand back true member-facing messages. If a verified recipient fact is added to B26's inputs, `'someone-else'` to a verified owner becomes a fire ground; carried with CMT-2743.
5. A card this machine cannot serve at the linked origin (absent or uncreated here) is "not available at this link: not the ask", because tapping it shows the person nothing; the hand-back says whether another machine may hold it. A row the budget cuts and a cold-index row are UNCONFIRMED and never fire. All three counts (`notLookedUp`, `notAvailable`, `notChecked`) are recorded per review.
6. No page load inside the review; the check is origin plus live card.
7. No separate lookup count. Card links are looked up in order until the existing evidence budget is full; the rest go in the existing "further links not listed" line as UNCONFIRMED. Contest: round 2 rejected a 20-lookup cap because `view()` reads an in-memory fold and the parent spec already looks up every card link; the bound that matters is prompt size, which the evidence budget already sets and was already contested and kept.
8. A gate-held operation is linked through the gate's own approval item, never through a hand-made card.
9. Same switch and ladder as B26; prompt-id suffix `-b26v2`. Graduation counts both `-b26` and `-b26v2` ids, with the grading rubric chosen by prompt version and ask type: under `-b26v2`, a linkless first ask made in full in the message (optionally mentioning its app copy) is graded a correct pass, not a miss, and the graduation-query fixture includes one such message; and the graduating reviewer must see graded `-b26v2` evidence covering both changed behaviours (a first-time pointer and a `'nobody'` card); how many cases are enough is that reviewer's judgment, not a fixed count. The 17 December date is the parent's soak and is not set here.
10. Overrides on a (1b) pointer are graded by the decision-quality reviewer's judgment, not a fixed list. The rule text names the expected legitimate cases as examples: the item exists but has no openable link (say where it is and how it is settled), the message asks the decision in full, or the conversation includes people who must not receive the item's link (say so, and send it privately). An override whose reason fits none of these and that the reviewer cannot otherwise justify is graded wrong, and (1b) overrides are counted on the ladder's metrics so a repeat of the 29 November message shows up.

## Open questions

None.

## Multi-machine posture

Card facts come from this machine's board view. A card another machine holds and this board has not replicated reads "not available at this link", because the link opens this machine's console, whose card route does not fetch from peers; the hand-back tells the agent to link it from the holding machine or wait for it to arrive. `waitingOn` is derived per call from the replicated card fold, so every machine that holds the card derives the same value; a fold that lags can briefly read stale, which the advisory floor absorbs.

## Side effects and risks

- More hand-backs on development agents for "waiting in your app" lines without an item link. That is the intent; each is advisory with a recorded override.
- Over-fire: a message that mentions the app in passing ("I added a button to the app") is not a pointer; the rule requires that something waits on the person.
- Not-available applies to (1a) references as well as (1b) pointers: a card link that this machine cannot serve fires in either branch, because the person who taps it sees nothing. This is a change from the parent spec's documented behaviour (it rendered `found: false` as unconfirmed); today's code renders `onBoard:false` and its HOW TO USE line already treats such a link as not a link to the ask, so the behavioural change against the running code is small, but it is stated here as a change.
- Prompt size: `waitingOn` adds about 25 characters per card row, inside the existing evidence budget.
- A false "it also shows in the app" beside a full in-message ask passes. The person can still answer from the message, so this is accepted.
- A pull-request link counts as the item for a "your review" claim whether or not a review was requested of this person; accepted, as B26 cannot see GitHub review requests.
- An agent can link some other card that IS waiting; only the judge reading the card title guards this.

## Tests (both sides of every boundary)

- Unit `tests/unit/messaging-tone-gate-b26.test.ts`: the rule text carries (1a)/(1b), the scoped under-fire sentence and the revised `other`-link sentence (the existing `toContain` strings for the old condition (1) and under-fire wording move with them); card rows render `waitingOn` when given and omit it when absent; a row for a card absent or uncreated here reads "not available at this link"; a not-looked-up row and a cold-index row read UNCONFIRMED; card links past the budget are counted in the existing "N further links not listed" line (the same string, pinned); the prompt id ends `-b26v2`.
- Unit `tests/unit/work-board-owner-waiting-state.test.ts`: the mapping table in §2 row by row: `'owner'` for lane waiting-on-you (including a non-internal `not-started` card), `'someone-else'` for waiting-on-others, `'nobody'` for done, archived, with-agent (including agent-carried held, parked, quiet, unknown), removed and agent-internal; omitted for an uncreated fold. Per-ask tests: "Can I move our meeting? Reply yes here. It also shows in your app." (passes, same decision); "Can I move our meeting? Reply yes here. Your separate spending approval is waiting in the app." with no link for the spending approval (fires). Meaning tests on the same candidate shape: an ordinary question with "reply yes here" (passes, chat is the accepted action); "open the request and tap Approve" with the approval page link (passes); "reply yes here or tap Approve on the page" beside the page link (passes, a dual-channel operation is possible); "this can only be approved in the app, so just reply yes here" (fires, the message contradicts itself); "reply yes here" about a held operation with no page link or app mention (passes, accepted action unknown). Cold index: gather with an unwarmed index does no disk read, rows read UNCONFIRMED with `notChecked` equal to the found cards, and the rebuild runs after the review; the first review after `invalidate()` records a non-zero `notChecked`. Not-available: a missing card as the only link (fires) and beside a valid original-message link with the full ask (fires, the hand-back says to remove the dead link). Route test: a card present only on a peer's board, linked at this machine's origin, renders "not available at this link" with the peer wording; the same id on a single-machine agent renders "no such card". For every `CardStatus` and both carrier kinds, `'owner'` holds exactly when the card is created, not internal, not removed and its lane is waiting-on-you; `waitingOnOwnerCount` is unchanged on a fixture board that includes an uncreated fold and a non-internal `not-started` card. A removed card's title never appears in the rendered B26 section.
- Unit (route facts): `gatherWaitingAskFacts` calls `view()` once per card, computes card rows before awaiting the Telegram lookup, stops looking up when the evidence budget is full, renders an absent or uncreated card as "not available at this link" (peer wording when another registered machine exists, "no such card" otherwise), passes the same `ownerStartDecision` the owner board view passes, and records the not-looked-up and not-available counts. Both edited strings in `renderWaitingAskSection` (link-counts text and HOW TO USE) are pinned. Order test: gather fills the budget exactly with card rows; render keeps every card row, drops log rows first (render today emits log rows before card rows, so this change reorders them), and the "further links not listed" number equals `notLookedUp` plus the log rows it dropped.
- Meaning-level boundary evidence (live, recorded in the side-effects artifact), the real gate model on: a first-time "waiting in your app" pointer with no link (fires); the same with the card link and a restatement (passes); a first-time ask made in full in the message that also says it shows in the app (passes); a link to the app home only (fires); a link to the exact decision document with a restatement (passes); a "waiting on you" claim linking a `'nobody'` card plus its original message (fires); a member-facing "waiting on you" over a `'someone-else'` card (passes); a passing mention of the app (passes); the incident's text with no item existing (fires).

## Maturation plan

- **ladder:** toneGate.waitingAskLinks
- **test-agent-live:** (Live-User-Channel Proof Before Done) a throwaway agent with the Telegram live-test demo bot and group, running a quick tunnel so its console has a phone-openable origin. A user-role session drives the real Telegram reply path: (a) a first-time "waiting in your app" message with no link is handed back; (b) the revision with the card link is sent, and the user-role session opens that link at 390x844 and at 1280x728 and taps the same link from inside the Mac app's conversation, confirming the card opens ready to act there (Justin's surface on 29 November) and confirms the card screen shows the waiting item; (c) a "waiting on you" claim linking a done card is handed back. Slack: the same three on the Slack contract test workspace (test channel #dcproof-test), run on the M5, which holds that workspace's bot token in its vault; the Studio has none, so the Slack leg is booked on the M5 rather than skipped. The app channel is covered by (a) and (c) through the app reply route, which renders B26 the same way. Recorded as a signed PASS/FAIL matrix in the side-effects artifact.
- **dev-agent-live:** live on Echo and other development agents from the release that carries it, under B26's existing switch `toneGate.waitingAskLinks.enabled` (already on for development agents); first real use is the next agent message on Echo that says something waits for Justin elsewhere.
- **fleet:** dark on the fleet, as B26 is; it reaches the fleet with B26's own graduation, never separately (§3).
- **graduation criterion:** B26's existing criterion (parent spec), with its query reading both `tone-gate-sigv1-b26`/`-jev-b26` and `-b26v2` prompt ids, graded by prompt version and ask type, plus graded `-b26v2` evidence covering a first-time pointer and a `'nobody'` or not-available card (Frontloaded Decision 9); no earlier than 17 December 2026; tracked as CMT-2746.
- **dark-window:** fleet dark until B26 graduates, reviewed by 17 December 2026 under CMT-2746.

## Work carried outside this change

State-checking non-card items is not built here and has an owner: whether a linked approval page, decision document or other Needs-you item is still open. The pointer clause already requires their links; only the open-or-settled check is carried outside. Owner: Echo (One Decision Card). <!-- tracked: CMT-2743 -->

> **CMT-2743** — "Extend B26 item facts to the Needs-you projection (ownerNeedsSources) so non-card waiting items are state-checked too; spec by Fri 11 Dec 18:00 PST."

Two more pieces this spec names are carried by commitments; their registry text, as generated into `docs/specs/carriers/waiting-in-app-checked-links.json`:

> **CMT-2746** — "Make the B26 fleet graduation call no earlier than 17 Dec 2026 under docs/specs/waiting-in-app-checked-links.md Frontloaded Decision 9: read both -b26 and -b26v2 prompt ids, grade by prompt version and ask type, and require graded -b26v2 evidence covering a first-time pointer and a 'nobody' or not-available card; how many cases are enough is the graduating reviewer's judgment, not a fixed count."

> **CMT-2745** — "After PR 3788 merges, extend classifyAskLinks to decode permanent agent card links with parseAgentLink and add them to cardRefs with ownConsole:false (UNCONFIRMED), with a classifier unit test; per docs/specs/waiting-in-app-checked-links.md §2."

## Left behind

Convergence reached the Tier 2 cap of six rounds. Every DESIGN finding raised through round 6 was fixed in the text above, except two contested and kept, each with its reason:

- Firing on `'someone-else'` to an owner recipient (round 5, outside reviewer): B26 has no reliable recipient fact; Frontloaded Decision 4 records the contest, and CMT-2743 carries it.
- A hard fire on a chat "yes" beside an approval page (round 4/5, outside reviewer): kept as suggestion text until an accepted-action fact exists, because one operation may accept both.

Neither concerns safety, security or data loss: B26 is advisory, and both can only under-fire.

## Rollback

Revert the rule text, the optional fact field, the shared method, the shared serialiser and count function, the decision-context field, the prompt-id suffix, and the graduation-query sentence in `docs/specs/waiting-on-you-links.md` (Maturation plan, graduation criterion), which this change edits to read both `-b26` and `-b26v2`. No state, migration or config to undo.
