- **Harm:** the server can send a reason together with the state of a project. The page shows it only when the state is "not known". A project without a done list that is called "Moving" because of its last message then looks as if somebody had checked it. Seen on 26 December 2026 in Chrome with made-up projects.
- **Smallest change:** one line in the model of the list: a row without a done list shows its reason as it stands.
- **Left out on purpose:** tracked projects show nothing new. The words "Why it's not known:" stay for the state "not known". The closed row, the signs and the order are unchanged, and so is the server.

# Side-Effects Review — Group: a project without a done list says what its state rests on

**Version / slug:** `group-untracked-state-reason`

**Change class:** correction — corrects: observed: on 26 December 2026 the page dropped the reason that comes with a project state, unless the state was "not known"; shown in Chrome with made-up projects — surface: dashboard, Work, the opened row of a project

## Summary of the change

projects-model.js passes on the reason of a row that has no actions, which is how the server marks a project without a done list. Tier 1, the lightest of the review levels: one sentence in an opened row, undone by a revert.

## Composition

The single member is upgrades/side-effects/untracked-state-reason.md, with its plain record upgrades/side-effects/untracked-state-reason.eli16.md and its release fragment upgrades/next/untracked-state-reason.md.

## Decision-point inventory

None. The row tells; it decides nothing about a project.

## 1. Over-block

None. Nothing is refused.

## 2. Under-block

The closed row does not tell a checked state from a guessed one. The reason is one tap away.

## 3. Level-of-abstraction fit

Simplest sound route: the one place that already decides whether a reason is shown.

## Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The server change that gives these projects a state and a reason (1410) works without this line, and this line shows nothing until a reason is sent. The order of the two does not matter.

## 6. External surfaces

The opened row of a project on the Work page. No route, request format or stored data changes.

## 6b. Operator-surface quality

One plain sentence, right under the state it explains. No button, value or id is added, and the closed row is unchanged. At 390 pixels nothing runs off the side.

## 6c. Delight the user

Nobody has to wonder how the page knows that a project moves.

1. Clear visual hierarchy: the state first, then what it rests on.
2. One obvious next action: the way to the conversation stands right below, as before.
3. Calm spacing and type: one more line in the same quiet type.
4. No internal ids or raw formatting: one plain sentence.
5. Polish matched across surfaces: phone and computer show the same sentence.

The pictures show made-up projects.

The first row opened. Phone

- Before: upgrades/side-effects/shots/untracked-state-reason/before-open-390.png

![Before: The first row opened. Phone](shots/untracked-state-reason/before-open-390.png)

- After: upgrades/side-effects/shots/untracked-state-reason/after-open-390.png

![After: The first row opened. Phone](shots/untracked-state-reason/after-open-390.png)

The first row opened. Computer

- Before: upgrades/side-effects/shots/untracked-state-reason/before-open-1280.png

![Before: The first row opened. Computer](shots/untracked-state-reason/before-open-1280.png)

- After: upgrades/side-effects/shots/untracked-state-reason/after-open-1280.png

![After: The first row opened. Computer](shots/untracked-state-reason/after-open-1280.png)

## 7. Multi-machine posture

No state. The page shows what it has already read, from the same read as before. Who can see a reason does not change: the server gives the projects, with everything in them, to the owner only and sends every other member of a team an empty list.

## 8. Rollback cost

Revert the commit. Nothing is stored.

## Conclusion

A guess is named as a guess. Both versions of the page in Chrome on 26 December 2026, five made-up projects without a done list, at 390 by 844 and at 1280 by 728. With the change the opened row shows the reason, without it not. Nothing runs off the side.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

## Evidence pointers

tests/unit/work-projects-read.test.ts. Both versions of the page in Chrome on 26 December 2026, five made-up projects without a done list, at 390 by 844 and at 1280 by 728. With the change the opened row shows the reason, without it not. Nothing runs off the side.

## Seen before

- **Searched:** every use of the reason in the page, in the server and in the tests, and open pull requests on the project list.
- **Found:** one place that shows it, for "not known" only, with one test. The change of the first phone screen (1378) edits the same file beside this line and is the base.
- **Not a repeat:** no earlier change showed or removed this reason for another state.

## Constitution check

One completed run, 113 standards, one possible point, answered. One sentence was added to the paper; no code changed.

- **An agent serves a team: may the viewer see what the reason says?** The server decides that before the page gets anything. It gives the projects to the owner and an empty list to every other member; an existing case in the same test file holds this ("a member still gets nothing"). The reason comes in the same answer as the name and the state of the project, so nobody sees more projects than before. If the server ever shares projects with members, it has to decide about the reason there, as about every other field.

## Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code of the draft on 26 December 2026. Design Standards, a session that did not write the change either, looked at all four pictures on the same day.

**Verdict:** PASS on the code, without a condition; sign-off on the look

1. One line, and five cases that cover its whole table: with and without a reason, not known, tracked.
2. The sentence is written as text, not as markup, and stands in the opened row only.
3. On the answer of the server of that day it changed nothing, because no project carried a reason. It shows only once the server sends one.
4. Design Standards: the explanation sits directly under the state, takes two lines at 390 pixels and one at 1280, and leaves the way to the conversation clear. No layout change is needed.
5. Design Standards finds the words "done list" in the sentence of the server too technical. The page shows what the server sends; a plainer sentence is proposed to the authors of the server change and needs no change here.

**Pictures reviewed (Design Standards):** before-open-390.png, after-open-390.png, before-open-1280.png and after-open-1280.png.
