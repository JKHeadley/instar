# Side-Effects Review — The feedback receipt names report number and version

**Version / slug:** `group-feedback-receipt-version`

**Change class:** correction — corrects: observed: report fb-135e3043-add was filed on version 1.3.1944, but its receipt gave only the number, so it could not be compared with 1.3.1952, the first published version with the fix — surface: the receipt an agent gets, and passes on, when it reports a problem

1. **Harm:** the receipt of `POST /feedback` gave the report number without the version the report was filed on, so a person could not compare the affected version with the version of a fix. One case was examined, fb-135e3043-add; how often people were left without the version was not counted. The old code gave it on no receipt.
2. **Smallest change:** one sentence before the existing message, one new field, and one awareness entry that tells the agent to pass the sentence on.
3. **Left out:** looking up a receipt by its number (a separate change); any statement that something is fixed; the command line's own output in `src/cli.ts`, which prints the number from the `id` field and still works; and the version that a retried report carries upstream, which `FeedbackManager` takes from the version running at the retry.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Number and version stand together on the receipt; an unknown version is said to be unknown | group-feedback-receipt-version.md | upgrades/side-effects/feedback-receipt-version.eli16.md |

## Decision points

None is added. The same reports are accepted and refused, stored and sent as before.

- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** not applicable; the route's checks are untouched.
3. **Level of abstraction:** the sentence is built where the answer is built, from the stored item. The version is not read a second time, so receipt and stored report cannot differ.
4. **Signal vs authority:** no authority is added. See docs/signal-vs-authority.md.
5. **Interactions:** the start of `message` changes. A search of src, scripts, templates, skills, dashboard, tests, site and docs found no reader of the old text.
6. **External surfaces:** the answer has one more field. What is sent upstream does not change.
7. **Multi-machine posture:** machine-local by design: the receipt names the version of the machine that filed the report.
8. **Rollback cost:** revert the commit. No stored format changes.

## Framework generality

The route and the awareness entry are the same for claude-code, codex-cli and gemini-cli sessions; there is no branch on the framework.

## Self-action

unbounded-self-action: no timer, retry, job or message is added.

## Tests

- Without the change but with the new tests, on 24 December 2026: exactly the 4 new cases fail (receipt scr-js812red1-8eea8e6f).
- With the change: on 24 December 2026, joined with main dd34ab01, 137 of 137 unit, 8 of 8 integration and 17 of 17 e2e cases pass, none skipped (receipt scr-js812fix1-4aac2290). A further 37 test files that read the awareness entries or name the route pass too, joined with main 2cf2b4fd: 720 of 720 unit, 76 of 76 integration and 8 of 8 e2e cases, none skipped (receipt scr-js812fix2-0b2e3095).
- Lint with the type check of the whole program: green on 24 December 2026.

## 6b. Operator-surface quality

No page or button changes. The new sentence is one plain sentence before the old one.

## 6c. Delight the user

The person sees the receipt when the agent passes it on in a conversation. No code of a page changes; only the words in the bubble do.

The first thing the bubble says is now the pair a person needs, number and version; the rest reads as before. It fits at 390 wide without sideways scrolling. The number is an internal id shown on purpose: it is what the person quotes later. It breaks at its hyphen across two lines at this width. The iPhone and Android apps show the same words in their own bubbles; they were not photographed.

Both pictures show the console's own conversation page from this tree in Chromium, 390 by 844, in the same state, on 24 December 2026. A small fixture server answered with invented conversation data; the receipt text is the route's sentence with the number and version of the example report. They are not pictures of a live conversation. "Could not check what needs you" appears in both because the fixture answers only the conversation routes.

- Before: [upgrades/side-effects/shots/feedback-receipt-version/before-390.png](shots/feedback-receipt-version/before-390.png)
- After: [upgrades/side-effects/shots/feedback-receipt-version/after-390.png](shots/feedback-receipt-version/after-390.png)

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One answer gains a sentence and a field; no action is added.

## Seen before

- **Searched:** the history of main for the route, the open pull requests and the waiting packages named by Studio Turns, on 24 December 2026.
- **Found:** the version has been stored with each report, but no earlier change put it on the receipt.
- **Differs:** this change touches what the reporter is told, not what is stored or sent.

## Constitution check

One completed run on the final text, 24 December 2026, 112 standards, no finding. The two pictures cannot be read by the check and were left out of its input; a separate reader looked at them, see below.

## Second-pass review

**simplestRobustRoute** Outcome: a person can compare the affected version with the version of a fix. The route is the smallest: the answer names what is already stored. No piece can stop or delay anything.

**Reviewer:** Ladder Operations, who did not write this change, read all four code and test files at head c2ed622f and passed the code on 24 December 2026. It read the lines that fill a missing version itself; that nothing reads the old text rests on the author's search.

**Pictures reviewed:** a separate reader, who did not write this change, looked only at the two pictures, upgrades/side-effects/shots/feedback-receipt-version/before-390.png and upgrades/side-effects/shots/feedback-receipt-version/after-390.png, on 24 December 2026: CONCUR. Number and version stand together and are readable at 390 wide, and nothing claims a fix. The only new blemish is that the number breaks at its last hyphen, so its ending "add" starts a line; no character is lost.
