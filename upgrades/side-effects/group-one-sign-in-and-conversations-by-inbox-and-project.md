# Side-Effects Review — Group: one sign-in for the everyday on the dashboard, and conversations by inbox and by project

**Version / slug:** `group-one-sign-in-and-conversations-by-inbox-and-project`

**Change class:** capability — ladder: not applicable: an existing sign-in counts on more pages and one page sorts its list in two more ways, with no decision that a model makes

1. **Harm, one per member:** (1) The pages for learned skills, ideas, permission slips, development, projects, notifications and others asked for the PIN at each small answer, and some of them did not open at all after Face ID in the phone app. In the code of 26 December 2026 each of these routes asks for a PIN of its own, or takes only the sign-in made with the PIN. (2) A person who opens the page sees every conversation in one list. A chat in which the agent works, one that waits for somebody else and one that is simply quiet look alike, so the person reads through all of them to find what matters. (3) A person who looks for a chat of one project has to know where it stands in the list. A question in Needs you shows its words but not its project, and a folded group does not show that a question waits inside.
2. **Smallest change:** (1) One list on the server says which acts are everyday and which facts of the stored record decide; every route asks that list, and the pages share one way to send. (2) One more button beside the two existing ones, one function that sorts the loaded rows into three groups, and one field in the answer of the project list that says whether background work was positively seen. (3) One function that joins projects and conversations by their real parents, one that finds the project of a question already shown in Needs you, and two small choices above the list.
3. **Left out:** (1) Pairing, giving a permission, connecting an app, retiring a skill, restoring what was stopped for harm, raising limits, going live, a passkey in the browser, and any change of how long a sign-in lasts. (2) Reminders, a button that sends and goes to the next question, settling a chat, and any change of which view opens first. (3) Moving a chat into another project by hand, a search in the list, and any guess of a project from the title of a chat.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| What gives more, removes for good or was stopped for harm keeps the PIN | group-one-sign-in-and-conversations-by-inbox-and-project.md | upgrades/side-effects/one-sign-in-and-conversations-by-inbox-and-project.eli16.md |
| A chat is folded only on positive evidence that it runs or waits by itself | group-one-sign-in-and-conversations-by-inbox-and-project.md | upgrades/side-effects/one-sign-in-and-conversations-by-inbox-and-project.eli16.md |
| A chat is placed by its recorded parent, never by its title | group-one-sign-in-and-conversations-by-inbox-and-project.md | upgrades/side-effects/one-sign-in-and-conversations-by-inbox-and-project.eli16.md |

Each member stands on the one before it and changes some of its files further, mostly the page Conversations. All three stand in one commit. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all three make the dashboard quicker to use for the same person, and each is built on the code of the one before. One test run serves all three. The last can be undone alone, the others only together with what stands on them.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** the three meet on the page Conversations: the sign-in opens it, and the two views sort the same loaded rows. None changes an answer of another.
- **Which setting removes it?** None is needed: the PIN works everywhere as before, All shows the plain list, and a revert removes the rest.

## Side-effects questions

1. **Over-block:** An act that is not on the list, or whose record cannot be read clearly, keeps the PIN, also when it is harmless. A chat that only seems to run stays under Recent, also when a person would have folded it. A chat whose parent is not known stays under Other chats, also when a person would know where it belongs.
2. **Under-block:** Within 15 minutes of a sign-in somebody at the same open page can say no, put aside or look without a new PIN. That gives no more rights, and the same person could do it with one PIN before. A folded chat can get a new question by hand in the same minute. It stands in Needs you with the next reading, and the button shows the unread message. A chat with a wrong parent in the records stands under the wrong project. The view shows the records; it does not judge them.
3. **Level of abstraction:** each change stands in the one place that decides the matter.
4. **Signal vs authority:** the key of the agent alone never counts as the owner. Giving a permission, approving a request, pairing, connecting an app, raising a limit and going live keep the PIN. The two views decide nothing and answer nothing. See docs/signal-vs-authority.md.
5. **Interactions:** the sign-in opens the page Conversations, and the two views sort the same rows there; none changes an answer of another. The shared limit on wrong PINs counts as before, and a PIN sent along is always checked first. Pins, unread numbers and the strip Needs you work as before. The Chief of Staff stays on top in every view, and View question leads to the same request that stands in Needs you.
6. **External surfaces:** Fifteen pages of the dashboard; the PIN sheet has one more sentence, and one sentence stands where a skill is kept on another computer; The page Conversations has one more view button, three fold buttons and two sentences; The grouped view is named Projects and shows the tree, with an order and a source to choose, and a question in Needs you names its project.
7. **Multi-machine posture:** both sign-ins count only on the machine that gave them and are never passed on. A learned skill kept on another machine is answered on the page of that machine. Projects and conversations are read as today, over all machines that answer, and one that did not answer is named or counted. Only the owner gets project rows from the server.
8. **Rollback cost:** revert the commit. The PIN is asked again at each of these acts, the Inbox button is gone and the groups are as they were. An older machine ignores the new field in a notification choice; no other record changes its form.

## Framework generality

The dashboard is the same for claude-code, codex-cli and gemini-cli; none of the changes looks at which one runs.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- One sign-in: without the repair, with the new tests, 181 of 241 cases of the nineteen test files pass and exactly 60 fail; with it, joined with main, all 2601 cases of the 138 named files pass (1978 unit, 465 integration, 158 end to end), taken over six runs. In the first of them one case closed the PIN sheet before it had opened on a busy machine; it now waits for the sheet, and only this test changed since.
- The Inbox: without the change, with the new tests, 220 of 227 cases of the six test files pass and exactly seven fail; with it, joined with main, all 2967 cases of the 159 named files pass (2127 unit, 723 integration, 117 end to end), and 10 more are switched off in main itself.
- The projects: without the change, with the new tests, 152 of 156 cases of the four test files pass and exactly four fail; with it, joined with main, all 595 cases of the 38 named files pass (536 unit, 50 integration, 9 end to end).

## 6b. Operator-surface quality

Agent proposes, operator approves: every act stays a tap of the owner, and the key of the agent alone answers nothing. The PIN sheet says in one more sentence for how long it counts, and where the PIN stays it says why. Before a permission ends, everything that ends with it stands there by name. The page Conversations has one more view button, three fold buttons, two choices and the tree of the projects; no question is counted twice. No number of a record, no route and no name of a setting is shown.

## 6c. Delight the user

A person types the PIN once and then simply answers, sees at one glance what runs without them, and finds everything of a project in one place.

The pictures show invented ideas, skills, people, computers, projects and conversations.

The first answer on the page of ideas. Phone:

Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-1-first-idea-390.png
After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-1-first-idea-390.png

The first answer on the page of ideas. Computer:

Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-1-first-idea-1280.png
After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-1-first-idea-1280.png

The second answer right after it. Phone:

Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-2-second-idea-390.png
After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-2-second-idea-390.png

The second answer right after it. Computer:

Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-2-second-idea-1280.png
After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-2-second-idea-1280.png

A learned skill, opened from the phone. Phone:

Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-3-learned-from-the-phone-390.png
After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-3-learned-from-the-phone-390.png

A learned skill, opened from the phone. Computer:

Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-3-learned-from-the-phone-1280.png
After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-3-learned-from-the-phone-1280.png

Conversations, opened from the phone. Phone:

Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-4-conversations-from-the-phone-390.png
After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-4-conversations-from-the-phone-390.png

Conversations, opened from the phone. Computer:

Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-4-conversations-from-the-phone-1280.png
After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-4-conversations-from-the-phone-1280.png

Ending a permission. Phone:

Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-5-ending-a-permission-390.png
After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-5-ending-a-permission-390.png

Ending a permission. Computer:

Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-5-ending-a-permission-1280.png
After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-5-ending-a-permission-1280.png

The list of conversations with the view Inbox. Phone:

Before: upgrades/side-effects/shots/an-inbox-view-for-conversations/before-1-conversations-390.png
After: upgrades/side-effects/shots/an-inbox-view-for-conversations/after-1-conversations-390.png

The list of conversations with the view Inbox. Computer:

Before: upgrades/side-effects/shots/an-inbox-view-for-conversations/before-1-conversations-1280.png
After: upgrades/side-effects/shots/an-inbox-view-for-conversations/after-1-conversations-1280.png

The projects with their conversations. Phone:

Before: upgrades/side-effects/shots/conversations-in-the-tree-of-their-projects/before-1-projects-390.png
After: upgrades/side-effects/shots/conversations-in-the-tree-of-their-projects/after-1-projects-390.png

The projects with their conversations. Computer:

Before: upgrades/side-effects/shots/conversations-in-the-tree-of-their-projects/before-1-projects-1280.png
After: upgrades/side-effects/shots/conversations-in-the-tree-of-their-projects/after-1-projects-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Both sign-ins live in memory and end by themselves; the choice of the view is kept in the browser.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** each change stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run each), every run completed; every point is answered in the member's record: five points for the sign-in, all answered in the text, three points for the Inbox, all answered in the text, three points for the projects, all answered in the text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the pages), each one opened:** upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-1-first-idea-390.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-1-first-idea-390.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-1-first-idea-1280.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-1-first-idea-1280.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-2-second-idea-390.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-2-second-idea-390.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-2-second-idea-1280.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-2-second-idea-1280.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-3-learned-from-the-phone-390.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-3-learned-from-the-phone-390.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-3-learned-from-the-phone-1280.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-3-learned-from-the-phone-1280.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-4-conversations-from-the-phone-390.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-4-conversations-from-the-phone-390.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-4-conversations-from-the-phone-1280.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-4-conversations-from-the-phone-1280.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-5-ending-a-permission-390.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-5-ending-a-permission-390.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-5-ending-a-permission-1280.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-5-ending-a-permission-1280.png, upgrades/side-effects/shots/an-inbox-view-for-conversations/before-1-conversations-390.png, upgrades/side-effects/shots/an-inbox-view-for-conversations/after-1-conversations-390.png, upgrades/side-effects/shots/an-inbox-view-for-conversations/before-1-conversations-1280.png, upgrades/side-effects/shots/an-inbox-view-for-conversations/after-1-conversations-1280.png, upgrades/side-effects/shots/conversations-in-the-tree-of-their-projects/before-1-projects-390.png, upgrades/side-effects/shots/conversations-in-the-tree-of-their-projects/after-1-projects-390.png, upgrades/side-effects/shots/conversations-in-the-tree-of-their-projects/before-1-projects-1280.png, upgrades/side-effects/shots/conversations-in-the-tree-of-their-projects/after-1-projects-1280.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-6-gives-more-asks-390.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-6-gives-more-asks-1280.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-7-kept-on-another-computer-390.png, upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-7-kept-on-another-computer-1280.png, upgrades/side-effects/shots/conversations-in-the-tree-of-their-projects/after-2-folded-390.png, upgrades/side-effects/shots/conversations-in-the-tree-of-their-projects/after-2-folded-1280.png. The PIN sheet before has no label and no word about the time; after, it says that everyday things need no PIN for 15 minutes and names the box. The second answer needs no sheet, and the page says Declined. A learned skill and the page of conversations open from the phone without the PIN. Ending a permission names everything that ends, and bringing back a skill that was stopped for harm still asks and says why. A skill kept on another computer names it and has one button. The Inbox shows three counted buttons in place of the long list, and the question stays on top once. The view Projects shows the tree with thin lines, the question names its project, and a folded project keeps View question. Nothing overlaps at either width; on the narrow one the name of a chat three levels deep is shortened with dots.

## Agent proposes, operator approves

1. **Does the operator approve a pre-filled request rather than construct one?** Yes. The question, the idea, the skill or the permission stands there finished, and the owner taps one button.
2. **Is the authority text authored by the server from structured data?** Yes. The server decides from the stored record or the bound plan which act is everyday, and never from a word the page sends along.

## Member: One sign-in for everyday things on every page

- **Harm:** the pages for learned skills, ideas, permission slips, development, projects, notifications and others ask for the PIN at each small answer, and some of them do not open at all after Face ID in the phone app. In the code of 26 December 2026 each of these routes asks for a PIN of its own, or takes only the sign-in made with the PIN.
- **Smallest change:** one list on the server says which acts are everyday and which facts of the stored record decide; every route asks that list, and the pages share one way to send.
- **Left out on purpose:** pairing, giving a permission, connecting an app, retiring a skill, restoring what was stopped for harm, raising limits, going live, a passkey in the browser, and any change of how long a sign-in lasts.

### Summary of the change

everydayPages.ts holds the one list and the check of the sign-in. The routes hand it the stored facts. RenderedPlanStore.ts and FeedbackTriageStore.ts let a route look at a bound plan without using it up. owner-send.js sends an act with the least asking, and the pages use it.

### Decision-point inventory

Is this act everyday? The server's list decides with the stored record or the bound plan. Is the sign-in still good? The server's memory, the clock, the phone and the PIN decide at every use.

### 1. Over-block

An act that is not on the list, or whose record cannot be read clearly, keeps the PIN, also when it is harmless.

### 2. Under-block

Within 15 minutes of a sign-in somebody at the same open page can say no, put aside or look without a new PIN. Nothing of that gives more rights, and the same person could do it with one PIN before.

### 3. Level-of-abstraction fit

Simplest sound route: each page's existing routes, in the place of the PIN check they already had.

### Framework generality

Fifteen pages of the dashboard asked for the PIN again at small answers although the owner had just signed in. The sign-in now counts for everyday things there too; what gives more or removes for good asks as before.

### 4. Signal and authority

Agent proposes, operator approves: every act stays a tap of the owner. The agent's own key alone never counts as the owner. Giving a permission, approving a request, pairing, connecting an app, raising a limit and going live keep the PIN. So does ending a permission whose end also signs an account out, and using a skill again that was stopped because it did harm. Looking at conversations with the phone's proof opens no write. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The shared limit on wrong PINs counts as before; a PIN sent along is always checked first. The older dashboard pages and the phone's own signed answers work as before.

### 6. External surfaces

Fifteen pages of the dashboard; the PIN sheet with one more sentence, and one sentence where a skill is kept on another computer.

### 6b. Operator-surface quality

No page gets a new part. The PIN sheet says in one more sentence for how long it counts, and where the PIN stays it says why in one sentence. Before a permission ends, every single thing that ends with it stands there by name. A skill that is kept on another computer names that computer and, where it can be reached at a lasting address, has a button that opens the page there. Agent proposes, operator approves: every act stays a tap of the owner; the agent’s own key alone answers nothing.

### 6c. Delight the user

A person types the PIN once and then simply answers.

1. Clear visual hierarchy: the question first, the sentence about the next 15 minutes behind it.
2. One obvious next action: one button on the sheet; without the sheet the tap itself is the answer, and "Done." stands beside it.
3. Calm spacing and type: the sheets, rows and buttons the dashboard already uses; no new style.
4. No internal ids or raw formatting: a computer has its name, a permission its words.
5. On a phone the sentences wrap inside the sheet, and the list of what ends stays above the buttons.

The pictures show invented ideas, skills, people and computers.

The first answer on the page of ideas. Phone

- Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-1-first-idea-390.png

![Before: The first answer on the page of ideas. Phone](shots/one-sign-in-for-everyday-things-on-every-page/before-1-first-idea-390.png)

- After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-1-first-idea-390.png

![After: The first answer on the page of ideas. Phone](shots/one-sign-in-for-everyday-things-on-every-page/after-1-first-idea-390.png)

The first answer on the page of ideas. Computer

- Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-1-first-idea-1280.png

![Before: The first answer on the page of ideas. Computer](shots/one-sign-in-for-everyday-things-on-every-page/before-1-first-idea-1280.png)

- After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-1-first-idea-1280.png

![After: The first answer on the page of ideas. Computer](shots/one-sign-in-for-everyday-things-on-every-page/after-1-first-idea-1280.png)

The second answer right after it. Phone

- Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-2-second-idea-390.png

![Before: The second answer right after it. Phone](shots/one-sign-in-for-everyday-things-on-every-page/before-2-second-idea-390.png)

- After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-2-second-idea-390.png

![After: The second answer right after it. Phone](shots/one-sign-in-for-everyday-things-on-every-page/after-2-second-idea-390.png)

The second answer right after it. Computer

- Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-2-second-idea-1280.png

![Before: The second answer right after it. Computer](shots/one-sign-in-for-everyday-things-on-every-page/before-2-second-idea-1280.png)

- After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-2-second-idea-1280.png

![After: The second answer right after it. Computer](shots/one-sign-in-for-everyday-things-on-every-page/after-2-second-idea-1280.png)

A learned skill, opened from the phone. Phone

- Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-3-learned-from-the-phone-390.png

![Before: A learned skill, opened from the phone. Phone](shots/one-sign-in-for-everyday-things-on-every-page/before-3-learned-from-the-phone-390.png)

- After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-3-learned-from-the-phone-390.png

![After: A learned skill, opened from the phone. Phone](shots/one-sign-in-for-everyday-things-on-every-page/after-3-learned-from-the-phone-390.png)

A learned skill, opened from the phone. Computer

- Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-3-learned-from-the-phone-1280.png

![Before: A learned skill, opened from the phone. Computer](shots/one-sign-in-for-everyday-things-on-every-page/before-3-learned-from-the-phone-1280.png)

- After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-3-learned-from-the-phone-1280.png

![After: A learned skill, opened from the phone. Computer](shots/one-sign-in-for-everyday-things-on-every-page/after-3-learned-from-the-phone-1280.png)

Conversations, opened from the phone. Phone

- Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-4-conversations-from-the-phone-390.png

![Before: Conversations, opened from the phone. Phone](shots/one-sign-in-for-everyday-things-on-every-page/before-4-conversations-from-the-phone-390.png)

- After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-4-conversations-from-the-phone-390.png

![After: Conversations, opened from the phone. Phone](shots/one-sign-in-for-everyday-things-on-every-page/after-4-conversations-from-the-phone-390.png)

Conversations, opened from the phone. Computer

- Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-4-conversations-from-the-phone-1280.png

![Before: Conversations, opened from the phone. Computer](shots/one-sign-in-for-everyday-things-on-every-page/before-4-conversations-from-the-phone-1280.png)

- After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-4-conversations-from-the-phone-1280.png

![After: Conversations, opened from the phone. Computer](shots/one-sign-in-for-everyday-things-on-every-page/after-4-conversations-from-the-phone-1280.png)

Ending a permission. Phone

- Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-5-ending-a-permission-390.png

![Before: Ending a permission. Phone](shots/one-sign-in-for-everyday-things-on-every-page/before-5-ending-a-permission-390.png)

- After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-5-ending-a-permission-390.png

![After: Ending a permission. Phone](shots/one-sign-in-for-everyday-things-on-every-page/after-5-ending-a-permission-390.png)

Ending a permission. Computer

- Before: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/before-5-ending-a-permission-1280.png

![Before: Ending a permission. Computer](shots/one-sign-in-for-everyday-things-on-every-page/before-5-ending-a-permission-1280.png)

- After: upgrades/side-effects/shots/one-sign-in-for-everyday-things-on-every-page/after-5-ending-a-permission-1280.png

![After: Ending a permission. Computer](shots/one-sign-in-for-everyday-things-on-every-page/after-5-ending-a-permission-1280.png)

![New version: Bringing back a skill that was stopped for harm keeps the PIN and says why. Phone](shots/one-sign-in-for-everyday-things-on-every-page/after-6-gives-more-asks-390.png)

![New version: Bringing back a skill that was stopped for harm keeps the PIN and says why. Computer](shots/one-sign-in-for-everyday-things-on-every-page/after-6-gives-more-asks-1280.png)

![New version: A learned skill that is kept on another computer. Phone](shots/one-sign-in-for-everyday-things-on-every-page/after-7-kept-on-another-computer-390.png)

![New version: A learned skill that is kept on another computer. Computer](shots/one-sign-in-for-everyday-things-on-every-page/after-7-kept-on-another-computer-1280.png)

### 7. Multi-machine posture

Both sign-ins count only on the machine that gave them and are never passed on. A learned skill kept on another machine is answered on that machine's own page.

### 8. Rollback cost

Reverting the commit brings back the PIN at each of these acts. No record changes its form.

### Conclusion

One sign-in is enough for the everyday on every page, and the PIN is kept for what gives more or cannot be taken back. After the installation one everyday answer each on Learned, Ideas and Development and the opening of Conversations are done on the real pages with one PIN in all. The way through the phone app is tried on a phone together with the next app version.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored: both sign-ins live in memory and end by themselves.

### Evidence pointers

tests/unit/everyday-pages.test.ts, tests/unit/console-everyday-pages.test.ts, tests/integration/everyday-pages-routes.test.ts, tests/e2e/everyday-pages-alive.test.ts, and one case each in the tests of the changed routes and pages; tests/unit/console-late-close.test.ts now ends a permission that keeps the PIN, and two tests of the machine care routes expect the new words. After the installation one everyday answer each on Learned, Ideas and Development and the opening of Conversations are done on the real pages with one PIN in all. The way through the phone app is tried on a phone together with the next app version.

### Seen before

- **Tried by hand before the tests:** the pages with invented records in a page model, and the real routes with and without a sign-in, with an old one and with a PIN beside it; the booted server with a PIN sign-in and with an invented phone.
- **Limit:** in the message log three reads open with the page's sign-in: the status, the list with the newest messages, and a single record. The outcome of one sending and the kept text of one message are separate addresses with checks of their own; they are unchanged.
- **Limit:** the proof counts only on the computer that made it. Learned skills are kept on one computer; elsewhere the page says which one and offers its page.
- **Limit:** a phone that kept an older sign-in gets the proof only with an app version that answers the page's question. Until then the PIN is asked once in 15 minutes there, as on a computer.
- **Limit:** a page that was open before the update asks for the PIN as before, until it is loaded again.
- **What the records say:** in a notification choice, `dashboard-pin` names the page where it was chosen and is no evidence of a typed PIN. When the sign-in came from the phone, the new field `signIn` says so; an older machine ignores that field and still takes the choice. A declined request now also records which way was used: a typed PIN, the sign-in of the page or the sign-in of the phone.
- **Automatic sign-in repair:** only going back from "works by itself" to "asks first" is everyday. The server looks at the stored setting of the machine concerned; where repair is off or only watches, it refuses and changes nothing.
- **Limit:** after a reload of the page the PIN is asked once more, because the sign-in lives only in the page's memory.
- **Limit:** the pages of the older dashboard are unchanged and still send a PIN with each act.
- **Limit:** the agent can read the dashboard PIN on its own machine. That was so before and is so now; this change makes it neither better nor worse.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named five points; all are answered here.

- **The agent can read the PIN.** True before and after this change: the PIN is kept on the agent's own machine. Nothing here hands out a new way to it, and no act that gives more rights takes less than the PIN. The part for the phone goes the other way: its proof comes from a key that only the phone holds. A passkey for the browser is a piece of its own and is planned with a number.
- **The PIN remains in some places.** This change takes it away at the everyday things of fifteen pages. What stays was left out on purpose: giving more rights, pairing, connecting an app, removing for good, and bringing back what was stopped for harm. In the phone app the everyday things need only Face ID.
- **Learned skills stay on one computer.** That is how they were built: one computer writes the skill files, so two answers can never cross each other. The change does not alter that. It keeps the owner's sign-in from being passed to another machine, says in plain words where the skill is kept and offers that computer's page. When the computer cannot be reached the page says so and nothing is changed.
- **The way through the app was tried with a made-up app part.** The server and the pages were tried as they are. No trial on a real phone is claimed. It stands with its owner and its day in the list of checks after the installation.
- **Is the shared part needed?** The simplest way would have been one more condition in each of the routes. Then fifteen places would each decide for themselves what is everyday, and the next page would guess. One short list with one check takes the place of that; the routes keep the PIN check they had, and nothing new is stored or runs by itself.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 26 December 2026, read on 600f087d002136bf7785ac59b282b294c7ef7e60 and carried to head 2b8fb07307b65cb8784fc3a082e067e50a4eff17; CODE PASS on 27 December 2026 on head 0569bd51640385a4866a10b1ee054ae32876ed8c, which differs in one test file only; CODE PASS on 27 December 2026 on head edfe6910f557d666674866c4d87b91dee179a912, which differs from that in three lines of two test files; echo-identity-and-security-levels CODE PASS on the same lines

- Identity's first reading found one gap: a retire record that does not say whether the skill did harm counted as harmless, so restoring needed no PIN. Repaired with a case on the real record.
- The first version of this change hid the unlock button of the locked Messages page, found by the test run: the page decided from the words of the reason, and the change had new words. It now decides from the plain answer that the records are locked.
- Before that a separate reader named seven points; all are repaired, each with a case or a narrower sentence.
- The joined run of the group found a test whose made-up server said yes to every request, so the page never asked for the PIN there. Its permission now is one that also removes a sign-in, and its server asks for the PIN as the real one does; the program did not change.
- A later joined run found three old expectations of the words for the machine care routes, written as patterns, so the search for old words had not seen them. They expect the new words now; the program did not change. A search for patterns now runs beside the one for words.
- The bound plan decides for ideas; looking at conversations opens no change of them; ending a permission that signs an account out keeps the PIN; the phone's proof is never passed to another machine.
- **Pictures reviewed (c1-everyday):** before-1-first-idea-1280.png, before-1-first-idea-390.png, before-2-second-idea-1280.png, before-2-second-idea-390.png, before-3-learned-from-the-phone-1280.png, before-3-learned-from-the-phone-390.png, before-4-conversations-from-the-phone-1280.png, before-4-conversations-from-the-phone-390.png, before-5-ending-a-permission-1280.png, before-5-ending-a-permission-390.png, after-1-first-idea-1280.png, after-1-first-idea-390.png, after-2-second-idea-1280.png, after-2-second-idea-390.png, after-3-learned-from-the-phone-1280.png, after-3-learned-from-the-phone-390.png, after-4-conversations-from-the-phone-1280.png, after-4-conversations-from-the-phone-390.png, after-5-ending-a-permission-1280.png, after-5-ending-a-permission-390.png, after-6-gives-more-asks-1280.png, after-6-gives-more-asks-390.png, after-7-kept-on-another-computer-1280.png, after-7-kept-on-another-computer-390.png, on 26 December 2026, opened by the reviewer echo-design-standards: PICTURES OK at both widths, after a visible label on the PIN box, "Declined." instead of "Done." and one single button on the skill that is kept on another computer. echo-ladder-operations opens them again with the package.

Tier 1. Runtime file: src/server/everydayPages.ts (new), src/server/routes.ts, src/server/skillLearningRoutes.ts, src/server/ecosystemIdeaRoutes.ts, src/server/notificationRoutes.ts, src/server/originDisplayPreferences.ts, src/server/fleetUsageRoutes.ts, src/server/projectAppsRoutes.ts, src/server/telegramOriginRoutes.ts, src/server/conversationGraphViewer.ts, src/server/ConversationGraphSurface.ts, src/server/AgentServer.ts, src/server/mandatePin.ts, src/core/RenderedPlanStore.ts, src/core/ChiefOfStaffLoop.ts, src/core/SubscriptionReloginOperatorConfig.ts, src/feedback-factory/triage/FeedbackTriageStore.ts, src/localVerify/localVerifyRoutes.ts, src/localVerify/lineSteward/lineStewardRoutes.ts, src/monitoring/skillLearning/Retirer.ts, src/monitoring/skillLearning/types.ts, src/monitoring/SkillLearningSentinel.ts, docs/design/screens.json, dashboard/console/owner-send.js and fifteen pages under dashboard/console. Test file: tests/unit/everyday-pages.test.ts, tests/unit/console-everyday-pages.test.ts, tests/integration/everyday-pages-routes.test.ts, tests/e2e/everyday-pages-alive.test.ts, and one case each in the tests of the changed routes and pages; tests/unit/console-late-close.test.ts now ends a permission that keeps the PIN, and two tests of the machine care routes expect the new words.

- **Harm removed.** The pages for learned skills, ideas, permission slips, development, projects, notifications and others ask for the PIN at each small answer, and some of them do not open at all after Face ID in the phone app. In the code of 26 December 2026 each of these routes asks for a PIN of its own, or takes only the sign-in made with the PIN.
- **Smallest change.** One list on the server says which acts are everyday and which facts of the stored record decide; every route asks that list, and the pages share one way to send.
- **Left out on purpose.** Pairing, giving a permission, connecting an app, retiring a skill, restoring what was stopped for harm, raising limits, going live, a passkey in the browser, and any change of how long a sign-in lasts.
- **Over-block and under-block.** Over-block and under-block: which act counts as everyday.
- **Failure.** If the sign-in is missing, unreadable, too old or not known, nothing is written and the page asks for the PIN. If the app gives no answer, the page asks for the PIN.
- **Does the server wait?** No wait is added. On a tap inside the phone app the page waits at most one minute for the app, then it asks for the PIN.
- **Layer and authority.** Agent proposes, operator approves: every act stays a tap of the owner. The agent's own key alone never counts as the owner. Giving a permission, approving a request, pairing, connecting an app, raising a limit and going live keep the PIN. So does ending a permission whose end also signs an account out, and using a skill again that was stopped because it did harm. Looking at conversations with the phone's proof opens no write. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Both sign-ins count only on the machine that gave them and are never passed on. A learned skill kept on another machine is answered on that machine's own page.
- **External surfaces.** Fifteen pages of the dashboard; the PIN sheet with one more sentence, and one sentence where a skill is kept on another computer.
- **Rollback.** Reverting the commit brings back the PIN at each of these acts. No record changes its form.
- LIVE: on with the installation

### Seen before

- **Tried by hand before the tests:** the pages with invented records in a page model, and the real routes with and without a sign-in, with an old one and with a PIN beside it; the booted server with a PIN sign-in and with an invented phone.
- **Limit:** in the message log three reads open with the page's sign-in: the status, the list with the newest messages, and a single record. The outcome of one sending and the kept text of one message are separate addresses with checks of their own; they are unchanged.
- **Limit:** the proof counts only on the computer that made it. Learned skills are kept on one computer; elsewhere the page says which one and offers its page.
- **Limit:** a phone that kept an older sign-in gets the proof only with an app version that answers the page's question. Until then the PIN is asked once in 15 minutes there, as on a computer.
- **Limit:** a page that was open before the update asks for the PIN as before, until it is loaded again.
- **What the records say:** in a notification choice, `dashboard-pin` names the page where it was chosen and is no evidence of a typed PIN. When the sign-in came from the phone, the new field `signIn` says so; an older machine ignores that field and still takes the choice. A declined request now also records which way was used: a typed PIN, the sign-in of the page or the sign-in of the phone.
- **Automatic sign-in repair:** only going back from "works by itself" to "asks first" is everyday. The server looks at the stored setting of the machine concerned; where repair is off or only watches, it refuses and changes nothing.
- **Limit:** after a reload of the page the PIN is asked once more, because the sign-in lives only in the page's memory.
- **Limit:** the pages of the older dashboard are unchanged and still send a PIN with each act.
- **Limit:** the agent can read the dashboard PIN on its own machine. That was so before and is so now; this change makes it neither better nor worse.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named five points; all are answered here.

- **The agent can read the PIN.** True before and after this change: the PIN is kept on the agent's own machine. Nothing here hands out a new way to it, and no act that gives more rights takes less than the PIN. The part for the phone goes the other way: its proof comes from a key that only the phone holds. A passkey for the browser is a piece of its own and is planned with a number.
- **The PIN remains in some places.** This change takes it away at the everyday things of fifteen pages. What stays was left out on purpose: giving more rights, pairing, connecting an app, removing for good, and bringing back what was stopped for harm. In the phone app the everyday things need only Face ID.
- **Learned skills stay on one computer.** That is how they were built: one computer writes the skill files, so two answers can never cross each other. The change does not alter that. It keeps the owner's sign-in from being passed to another machine, says in plain words where the skill is kept and offers that computer's page. When the computer cannot be reached the page says so and nothing is changed.
- **The way through the app was tried with a made-up app part.** The server and the pages were tried as they are. No trial on a real phone is claimed. It stands with its owner and its day in the list of checks after the installation.
- **Is the shared part needed?** The simplest way would have been one more condition in each of the routes. Then fifteen places would each decide for themselves what is everyday, and the next page would guess. One short list with one check takes the place of that; the routes keep the PIN check they had, and nothing new is stored or runs by itself.

### Framework generality

Fifteen pages of the dashboard asked for the PIN again at small answers although the owner had just signed in. The sign-in now counts for everyday things there too; what gives more or removes for good asks as before.

## Member: An Inbox view for conversations

- **Harm:** a person who opens the page sees every conversation in one list. A chat in which the agent works, one that waits for somebody else and one that is simply quiet look alike, so the person reads through all of them to find what matters.
- **Smallest change:** one more button beside the two existing ones, one function that sorts the loaded rows into three groups, and one field in the answer of the project list that says whether background work was positively seen.
- **Left out on purpose:** reminders, a button that sends and goes to the next question, settling a chat, and any change of which view opens first.

### Summary of the change

workProjectsRoutes.ts adds the field chatActivity, "working", "waiting" or nothing. inboxSections in chats-model.js sorts the loaded rows with it. chats.js draws the view, keeps the choice in the browser and names the machines that did not answer.

### Decision-point inventory

Is this chat background work? Only the evidence of the project check decides, never the text of a message. Does something need the owner? The existing Needs you list alone decides that.

### 1. Over-block

A chat that only seems to run stays under Recent, also when a person would have folded it. That is the side on which a mistake costs nothing.

### 2. Under-block

A folded chat can get a new question by hand in the same minute. It then stands in Needs you with the next reading, and the button shows the unread message.

### 3. Level-of-abstraction fit

Simplest sound route: the page and the project list it already reads.

### Framework generality

The conversations page is one long list in which running work looks like something to answer. A new view, Inbox, folds the work that runs or waits by itself into two counted buttons and keeps everything uncertain in the ordinary list.

### 4. Signal and authority

Agent proposes, operator approves: the view decides nothing and answers nothing. It opens no new right; each chat, card and approval works exactly as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Pins, unread numbers, the tree of conversations and the two older views work as before. The strip Needs you is untouched.

### 6. External surfaces

The page Conversations of the dashboard: one more view button, three fold buttons and two sentences.

### 6b. Operator-surface quality

The page gets one more view button and, in that view only, three fold buttons. No request is shown a second time and none is hidden: Needs you stays where it is. Agent proposes, operator approves: the view decides nothing.

### 6c. Delight the user

A person opens the page and sees at one glance what runs without them.

1. Clear visual hierarchy: Needs you first, then the Chief of Staff, then three buttons with their numbers.
2. One obvious next action: the question on top; the folded buttons are quiet.
3. Calm spacing and type: the buttons, colours and rows the page already uses.
4. No internal ids or raw formatting: a machine that did not answer has its name or is counted.
5. On a phone Working and Waiting stand side by side and Recent below them, each at least 44 pixels high.

The pictures show invented conversations.

The list of conversations. Phone

- Before: upgrades/side-effects/shots/an-inbox-view-for-conversations/before-1-conversations-390.png

![Before: The list of conversations. Phone](shots/an-inbox-view-for-conversations/before-1-conversations-390.png)

- After: upgrades/side-effects/shots/an-inbox-view-for-conversations/after-1-conversations-390.png

![After: The list of conversations. Phone](shots/an-inbox-view-for-conversations/after-1-conversations-390.png)

The list of conversations. Computer

- Before: upgrades/side-effects/shots/an-inbox-view-for-conversations/before-1-conversations-1280.png

![Before: The list of conversations. Computer](shots/an-inbox-view-for-conversations/before-1-conversations-1280.png)

- After: upgrades/side-effects/shots/an-inbox-view-for-conversations/after-1-conversations-1280.png

![After: The list of conversations. Computer](shots/an-inbox-view-for-conversations/after-1-conversations-1280.png)

### 7. Multi-machine posture

The project list and the list of conversations are read as today, over all machines that answer. A machine that did not answer is now named by its name, or counted when its name is not known, instead of by its internal id. Team: only the owner gets project rows from the server, so a member or guest of the team sees no fold and no project state; which chats they see is decided as before.

### 8. Rollback cost

Reverting the commit removes the button; a browser that remembered Inbox shows the grouped view again.

### Conclusion

What runs by itself is folded, what needs an answer stays on top, and nothing uncertain is hidden. After the installation the page is opened once at both widths, read only: the numbers on the three buttons together with the Chief of Staff row must equal the loaded conversations, and every chat under Working and Waiting is held against the state of its project on the Projects page; a chat with an open question there is a fault.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The choice of the view is kept in the browser. Nothing else is stored.

### Evidence pointers

tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-chat-list-states.test.ts, tests/unit/work-projects-read.test.ts, tests/integration/work-door-project-actions.test.ts, tests/e2e/work-projects-alive.test.ts. After the installation the page is opened once at both widths, read only: the numbers on the three buttons together with the Chief of Staff row must equal the loaded conversations, and every chat under Working and Waiting is held against the state of its project on the Projects page; a chat with an open question there is a fault.

### Seen before

- **Read on the code:** the server says "working" or "waiting" only for a project that moves, has no open card, no check for the owner and no decision of the owner behind it. Everything else gets no mark and stays in the ordinary list.
- **Limit:** only loaded conversations are sorted. Older ones come with Show more, as before.
- **Limit:** when the project list is incomplete, no chat is folded: all stand under Recent, and one line says so.
- **Limit:** a chat that belongs to no project always stands under Recent.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **A new capability without its ladder.** The view is live for everybody with the installation, so there is no stage in which it waits in practice. It opens only by a tap, it writes nothing, and the view that opens first is unchanged. A ladder would guard a switch that does not exist.
- **The check after the installation proved only a sum.** Right, and changed: every chat under Working and Waiting is now held against the state of its project on the Projects page, and a chat with an open question among them is a fault. The rule itself is tested on both sides, with evidence and without.
- **Who of a team sees the new marks.** Read in the code: the server gives project rows to the owner only and answers everybody else with an empty list, so members and guests get neither a mark nor a fold. The text now says so. Names of machines come from the list the page could already read.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 26 December 2026, read on 3894bfc88cc81e8111c6458dd6493601049516cd and carried to head 2e0c7261fcbd56e4ef95b92d45b6a762312e1ba8

- The first reading asked for one thing: a folded button must show that a new message lies behind it. It now shows the number of unread messages, apart from the number of conversations.
- After the first test run two older cases still expected the old sentence about a machine that did not answer. They now expect the new one, and both are among the planned red cases.
- A chat is folded only on positive evidence from the project check; an open card, a check for the owner or a decision of the owner keeps it in the ordinary list.
- **Pictures reviewed (c1-inbox):** after-1-conversations-1280.png, after-1-conversations-390.png, before-1-conversations-1280.png, before-1-conversations-390.png, on 27 December 2026, opened by the reviewer of the papers, Claude Builder Three, who did not write the code: at both widths nothing is cut off or overlaps, the question stands on top once, and all names are invented.

Tier 1. Runtime file: src/server/workProjectsRoutes.ts, dashboard/console/chats.js, dashboard/console/chats-model.js, dashboard/console/console.css. Test file: tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-chat-list-states.test.ts, tests/unit/work-projects-read.test.ts, tests/integration/work-door-project-actions.test.ts, tests/e2e/work-projects-alive.test.ts.

- **Harm removed.** A person who opens the page sees every conversation in one list. A chat in which the agent works, one that waits for somebody else and one that is simply quiet look alike, so the person reads through all of them to find what matters.
- **Smallest change.** One more button beside the two existing ones, one function that sorts the loaded rows into three groups, and one field in the answer of the project list that says whether background work was positively seen.
- **Left out on purpose.** Reminders, a button that sends and goes to the next question, settling a chat, and any change of which view opens first.
- **Over-block and under-block.** Over-block and under-block: which chat is folded.
- **Failure.** If the project list does not answer, is incomplete or comes from an older server, no chat is folded and one line says so. If the sign-in changes while an answer is on its way, that answer is thrown away.
- **Does the server wait?** No wait is added. The view uses the project list the page already reads, kept for 30 seconds; until it answers, the chats stand under Recent.
- **Layer and authority.** Agent proposes, operator approves: the view decides nothing and answers nothing. It opens no new right; each chat, card and approval works exactly as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The project list and the list of conversations are read as today, over all machines that answer. A machine that did not answer is now named by its name, or counted when its name is not known, instead of by its internal id. Team: only the owner gets project rows from the server, so a member or guest of the team sees no fold and no project state; which chats they see is decided as before.
- **External surfaces.** The page Conversations of the dashboard: one more view button, three fold buttons and two sentences.
- **Rollback.** Reverting the commit removes the button; a browser that remembered Inbox shows the grouped view again.
- LIVE: on with the installation

### Seen before

- **Read on the code:** the server says "working" or "waiting" only for a project that moves, has no open card, no check for the owner and no decision of the owner behind it. Everything else gets no mark and stays in the ordinary list.
- **Limit:** only loaded conversations are sorted. Older ones come with Show more, as before.
- **Limit:** when the project list is incomplete, no chat is folded: all stand under Recent, and one line says so.
- **Limit:** a chat that belongs to no project always stands under Recent.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **A new capability without its ladder.** The view is live for everybody with the installation, so there is no stage in which it waits in practice. It opens only by a tap, it writes nothing, and the view that opens first is unchanged. A ladder would guard a switch that does not exist.
- **The check after the installation proved only a sum.** Right, and changed: every chat under Working and Waiting is now held against the state of its project on the Projects page, and a chat with an open question among them is a fault. The rule itself is tested on both sides, with evidence and without.
- **Who of a team sees the new marks.** Read in the code: the server gives project rows to the owner only and answers everybody else with an empty list, so members and guests get neither a mark nor a fold. The text now says so. Names of machines come from the list the page could already read.

### Framework generality

The conversations page is one long list in which running work looks like something to answer. A new view, Inbox, folds the work that runs or waits by itself into two counted buttons and keeps everything uncertain in the ordinary list.

## Member: Conversations in the tree of their projects

- **Harm:** a person who looks for a chat of one project has to know where it stands in the list. A question in Needs you shows its words but not its project, and a folded group does not show that a question waits inside.
- **Smallest change:** one function that joins projects and conversations by their real parents, one that finds the project of a question already shown in Needs you, and two small choices above the list.
- **Left out on purpose:** moving a chat into another project by hand, a search in the list, and any guess of a project from the title of a chat.

### Summary of the change

projectChatTree in chats-model.js joins projects and rows; projectRequest finds the project of a link that Needs you offers. needs-strip.js tells the page which links it shows. chats.js draws the tree and keeps pins and unread numbers.

### Decision-point inventory

To which project does a chat belong? The records decide: key, parent, known group. Does a question belong to a project? Only a link that Needs you already shows is matched.

### 1. Over-block

A chat whose parent is not known stays under Other chats, also when a person would know where it belongs.

### 2. Under-block

A chat with a wrong parent in the records stands under the wrong project. The view shows the records; it does not judge them.

### 3. Level-of-abstraction fit

Simplest sound route: the page, from data it already has.

### Framework generality

On the page Conversations the chats of one project are spread over a long list, and a question does not say to which project it belongs. The view Projects now shows each project with its chats below it, and the question names its project.

### 4. Signal and authority

Agent proposes, operator approves: the view shows and sorts; it answers nothing and gives no right. A question opens the same page as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The Inbox view, pins, unread numbers and Open project work as before. The Chief of Staff stays on top in every view.

### 6. External surfaces

The page Conversations: the renamed view, two choices above the list, the tree, and the name of the project at a question in Needs you.

### 6b. Operator-surface quality

The list gets a tree, two choices and the project name at a question. No question is counted twice: View question leads to the same request that stands in Needs you. Agent proposes, operator approves: the view decides nothing.

### 6c. Delight the user

A person looks for a project and finds everything of it in one place.

1. Clear visual hierarchy: the question with its project first, then the projects, then groups and other chats.
2. One obvious next action: View question stands beside the project it belongs to, also when it is folded.
3. Calm spacing and type: a thin line and an indent show the tree; the rows are the ones the page already uses.
4. No internal ids or raw formatting: projects and chats have their own names.
5. On a phone the two choices stand side by side, and the less used button to forget the browser moved to the end.

The pictures show invented projects and conversations.

The projects with their conversations. Phone

- Before: upgrades/side-effects/shots/conversations-in-the-tree-of-their-projects/before-1-projects-390.png

![Before: The projects with their conversations. Phone](shots/conversations-in-the-tree-of-their-projects/before-1-projects-390.png)

- After: upgrades/side-effects/shots/conversations-in-the-tree-of-their-projects/after-1-projects-390.png

![After: The projects with their conversations. Phone](shots/conversations-in-the-tree-of-their-projects/after-1-projects-390.png)

The projects with their conversations. Computer

- Before: upgrades/side-effects/shots/conversations-in-the-tree-of-their-projects/before-1-projects-1280.png

![Before: The projects with their conversations. Computer](shots/conversations-in-the-tree-of-their-projects/before-1-projects-1280.png)

- After: upgrades/side-effects/shots/conversations-in-the-tree-of-their-projects/after-1-projects-1280.png

![After: The projects with their conversations. Computer](shots/conversations-in-the-tree-of-their-projects/after-1-projects-1280.png)

![New version: The same list with the project folded. Phone](shots/conversations-in-the-tree-of-their-projects/after-2-folded-390.png)

![New version: The same list with the project folded. Computer](shots/conversations-in-the-tree-of-their-projects/after-2-folded-1280.png)

### 7. Multi-machine posture

Projects and conversations are read as today, over all machines that answer. When some could not be checked, one line in the view says so. Team: only the owner gets project rows from the server; for a member or guest the list of projects is empty, and which chats they see is decided as before.

### 8. Rollback cost

Reverting the commit brings back the groups as they were. No record changes its form.

### Conclusion

A chat is found under its project, and a question says where it belongs. After the installation the page is opened once at both widths, read only: every project of the project list stands in the view once, and a question in Needs you that belongs to a project names it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored.

### Evidence pointers

tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/integration/work-door-project-actions.test.ts, tests/e2e/work-projects-alive.test.ts. After the installation the page is opened once at both widths, read only: every project of the project list stands in the view once, and a question in Needs you that belongs to a project names it.

### Seen before

- **Read on the code:** a chat belongs to a project by its own key, by its real parent, or by the known group; never by its title.
- **Read on the code:** a question appears beside a project only if Needs you already offers its link. The page makes no question of its own.
- **Limit:** a project whose conversation is not loaded yet shows its title and "Open conversation"; the time and the last words come when the chat is loaded.
- **Limit:** the choice of order and source is not kept when the page is left.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **A new capability without its ladder.** It is live with the installation and stays in no practice stage. The grouped view existed before; it now follows the recorded tree of each project. It writes nothing, and the flat list is one tap away.
- **Who of a team sees projects and questions together.** Read in the code: the server gives project rows to the owner only, and everybody else gets an empty list. A question is matched only when the strip of that same person already shows its link. The text now says so.
- **The simplest sturdy way.** Start: the page has the projects, the conversations and the links of the open questions. End: each chat stands once under its project, and a question names it. Limits: no guess from a title, no new route, no new record, and nothing is placed when two projects claim it. A new answer of the server that joins all three was the other way; it would have been a second source for the same facts.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 26 December 2026, read on bcc051b0a14635cf5f11ad15bf12a7c9e0f1e0c6 and carried to head 5228fcd912aeff04f97fb174eec0f13c87c11a07

- A question is shown beside a project only when the strip at the top already offers its link; the page makes no request of its own and counts none twice.
- A chat is placed by its key, its recorded parent or its known group, never by its title. When two projects claim the same card or group, neither gets it.
- The first reading asked for the indent of the tree; the second head has it.
- **Pictures reviewed (c1-projects):** after-1-projects-1280.png, after-1-projects-390.png, after-2-folded-1280.png, after-2-folded-390.png, before-1-projects-1280.png, before-1-projects-390.png, on 27 December 2026, opened by the reviewer of the papers, Claude Builder Three, who did not write the code: at both widths nothing is cut off or overlaps, the question stands on top once, and all names are invented.

Tier 1. Runtime file: dashboard/console/chats.js, dashboard/console/chats-model.js, dashboard/console/needs-strip.js, dashboard/console/console.css. Test file: tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/integration/work-door-project-actions.test.ts, tests/e2e/work-projects-alive.test.ts.

- **Harm removed.** A person who looks for a chat of one project has to know where it stands in the list. A question in Needs you shows its words but not its project, and a folded group does not show that a question waits inside.
- **Smallest change.** One function that joins projects and conversations by their real parents, one that finds the project of a question already shown in Needs you, and two small choices above the list.
- **Left out on purpose.** Moving a chat into another project by hand, a search in the list, and any guess of a project from the title of a chat.
- **Over-block and under-block.** Over-block and under-block: which chat stands under which project.
- **Failure.** If the project list does not answer, the page shows the older groups. If it is incomplete, one line says so. If two projects claim the same card or group, neither gets it.
- **Does the server wait?** No wait is added. The view is drawn from the project list and the conversations the page already reads.
- **Layer and authority.** Agent proposes, operator approves: the view shows and sorts; it answers nothing and gives no right. A question opens the same page as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Projects and conversations are read as today, over all machines that answer. When some could not be checked, one line in the view says so. Team: only the owner gets project rows from the server; for a member or guest the list of projects is empty, and which chats they see is decided as before.
- **External surfaces.** The page Conversations: the renamed view, two choices above the list, the tree, and the name of the project at a question in Needs you.
- **Rollback.** Reverting the commit brings back the groups as they were. No record changes its form.
- LIVE: on with the installation

### Seen before

- **Read on the code:** a chat belongs to a project by its own key, by its real parent, or by the known group; never by its title.
- **Read on the code:** a question appears beside a project only if Needs you already offers its link. The page makes no question of its own.
- **Limit:** a project whose conversation is not loaded yet shows its title and "Open conversation"; the time and the last words come when the chat is loaded.
- **Limit:** the choice of order and source is not kept when the page is left.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **A new capability without its ladder.** It is live with the installation and stays in no practice stage. The grouped view existed before; it now follows the recorded tree of each project. It writes nothing, and the flat list is one tap away.
- **Who of a team sees projects and questions together.** Read in the code: the server gives project rows to the owner only, and everybody else gets an empty list. A question is matched only when the strip of that same person already shows its link. The text now says so.
- **The simplest sturdy way.** Start: the page has the projects, the conversations and the links of the open questions. End: each chat stands once under its project, and a question names it. Limits: no guess from a title, no new route, no new record, and nothing is placed when two projects claim it. A new answer of the server that joins all three was the other way; it would have been a second source for the same facts.

### Framework generality

On the page Conversations the chats of one project are spread over a long list, and a question does not say to which project it belongs. The view Projects now shows each project with its chats below it, and the question names its project.
