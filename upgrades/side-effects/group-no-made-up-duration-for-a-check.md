- **Harm:** the Development page promises "about 45 min" for every check, in three texts. The number is a constant in the page; nothing measures it. It was seen on a live row on 25 December 2026. A person plans with a time that has no source.
- **Smallest change:** the constant and the promise are gone from the three texts.
- **Left out on purpose:** the state, the place in line and the time a change has been waiting. No other duration takes the place of the old one. The same 45 minutes in the written guide for agents and in docs/specs/console-features/under-the-hood.md, line 235, are known and not part of this change.

# Side-Effects Review — Group: the Development page promises no made-up duration for a check

**Version / slug:** `group-no-made-up-duration-for-a-check`

**Change class:** correction — corrects: observed: on 25 December 2026 the Development page promised "about 45 min each" for the changes waiting in line, a fixed number that nothing measures — surface: Development page of the dashboard, the rows of waiting and running checks and the answer after a check is asked for

## Summary of the change

development-model.js loses VERIFY_MINUTES and its three uses, two in buildShipping and one in verifyWords. Tier 1, the lightest of the review levels: wording on one page, undone by a revert.

## Composition

The single member is upgrades/side-effects/no-made-up-duration-for-a-check.md, with its plain record upgrades/side-effects/no-made-up-duration-for-a-check.eli16.md and its release fragment upgrades/next/no-made-up-duration-for-a-check.md.

## Decision-point inventory

None. The page only words the queue.

## 1. Over-block

None. Nothing is refused.

## 2. Under-block

None known on this page.

## 3. Level-of-abstraction fit

Simplest sound route: the model file of the page, where the number stood.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The needs list also calls buildShipping, but takes only the rows that need the owner; those never carried the number.

## 6. External surfaces

The Development page of the dashboard: the second line of a waiting or running check, and the answer after a check is asked for. No route, request or stored data changes. Who sees it does not change: everybody who may already open this dashboard; nothing is shared with anybody else.

## 6b. Operator-surface quality

No control is added or moved. The primary action of the page stays the same. No raw values or ids are shown, and nothing destructive is offered. At 390 pixels nothing runs off the side.

## 6c. Delight the user

A short true line instead of a long guess.

1. Clear visual hierarchy: the state of a change is the only thing in its second line.
2. One obvious next action: unchanged.
3. Calm spacing and type: unchanged; the lines are shorter.
4. No internal ids or raw formatting: unchanged.
5. Polish matched across surfaces: one page serves phone and computer.

The pictures show the page code of both versions with made-up changes, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone. Real data were used for counting only (see the evidence).

Phone

- Before: upgrades/side-effects/shots/no-made-up-duration-for-a-check/before-390.png

![Before: Phone](shots/no-made-up-duration-for-a-check/before-390.png)

- After: upgrades/side-effects/shots/no-made-up-duration-for-a-check/after-390.png

![After: Phone](shots/no-made-up-duration-for-a-check/after-390.png)

Computer

- Before: upgrades/side-effects/shots/no-made-up-duration-for-a-check/before-1280.png

![Before: Computer](shots/no-made-up-duration-for-a-check/before-1280.png)

- After: upgrades/side-effects/shots/no-made-up-duration-for-a-check/after-1280.png

![After: Computer](shots/no-made-up-duration-for-a-check/after-1280.png)

## 7. Multi-machine posture

No state. The page words what the answering machine reports, as before.

## 8. Rollback cost

Revert the commit. Nothing is stored.

## Conclusion

The page says what it knows and promises no time. On 25 December 2026 the page code before the change showed "about 45 min" on every waiting and running check; after it, on none. The real page, run in Chrome with the old and the new code against a running server, read only, showed one change in line: with "about 45 min" before, without it after, its place in line in both.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is opened, sent or repeated by itself.

## Evidence pointers

tests/unit/console-development.test.ts. On 25 December 2026 the page code before the change showed "about 45 min" on every waiting and running check; after it, on none. The real page, run in Chrome with the old and the new code against a running server, read only, showed one change in line: with "about 45 min" before, without it after, its place in line in both.

## Seen before

- **Searched:** the constant, its three uses, their callers and tests, open pull requests, waiting changes and the history of the file.
- **Found:** no measurement behind the number, and no open work on it. The guide for agents repeats the number.
- **Differs:** nothing is replaced; an unsupported claim is removed.

## Constitution check

One completed run, 112 standards, two possible points, both right and answered; the code stays.

- **Who may see or act on this page?** The record now says it: everybody who may already open this dashboard. The change shares nothing and adds no action.
- **Is the change proven on the real surface?** Chrome ran the page code from before and after the change against a running server with its real data, read only. The one change in line showed "about 45 min" before and only its place in line after. What this does not prove is the installed dashboard itself: a look at it after the installation stays owed, and the record does not claim it.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 52eb4072 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. One change. The constant and its three texts go, and nothing else uses it.
2. A design paper still names the 45 minutes; it is listed under what was left out.

**Pictures reviewed (Ladder Operations):** before-390.png, after-390.png, before-1280.png and after-1280.png were opened by the reviewer. Good: the rows stay calm.
