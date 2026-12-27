- **Harm:** a person who wants to work with the agent on a computer has to pick up the phone three times. Seen on 26 December 2026 with a real browser: scan for documents, a second approval for the dashboard, a third for conversations. A fault was found on the way: after a code that ended badly the browser sent the same key again, which the agent refuses for good.
- **Smallest change:** one agreed text of fourteen lines, one new address for the yes and one record of it. The three rights themselves are the ones that exist already.
- **Left out on purpose:** the phone’s half comes with the next version of the app. Passwords, keys, the PIN and pairings keep their own proof. Members and guests get nothing new.

# Side-Effects Review — Group: one yes on the phone opens documents, dashboard and conversations on a computer

**Version / slug:** `group-one-yes-for-a-linked-computer`

**Change class:** capability — ladder: not applicable: one path of an existing approval, with no decision that a model makes

## Summary of the change

computerConsent.ts makes the offer, checks the yes, writes it down first and then carries it out or takes it back. computerConsentText.ts holds the fourteen lines, which the app builds too. documentLinkRoutes.ts keeps the codes as before and asks the record for the page. MobileDeviceKeys.ts stores both keys in one write.

## Composition

The single member is upgrades/side-effects/one-yes-for-a-linked-computer.md, with its plain record upgrades/side-effects/one-yes-for-a-linked-computer.eli16.md and its release fragment upgrades/next/one-yes-for-a-linked-computer.md.

## Decision-point inventory

Which rights: only the two the phone can show. Who may say yes: an owner’s phone with a key guarded by Face ID. What counts: the fourteen lines, compared with the agent’s own record.

## 1. Over-block

A yes given after the PIN changed, after five minutes or for another build of the app is refused, and the person scans once more.

## 2. Under-block

None known. Every right comes from the lines the phone signed, and the agent compares them with its own record byte for byte.

## 3. Level-of-abstraction fit

Simplest sound route: the existing codes, the existing list of devices, the existing shared key record and the existing question whether an approval stands.

## Framework generality

Today a computer needs three approvals: the link for documents, one more for the dashboard and one more for conversations. This is the agent’s and the page’s half of one approval for all three. The other half is a coming version of the phone app.

## 4. Signal and authority

The owner decides on the phone, for one computer and at most 30 days. The page proves its keys and asks; the agent never approves by itself. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Linking for documents only is unchanged, also from a phone that could offer more. The separate approvals for dashboard and conversations stay for computers linked before. Forget, Remove, a new PIN and the end of the link end this approval as they end the others.

## 6. External surfaces

The page looks as today until a phone that knows both choices has scanned. Then the opening text and the last step say what the two choices open, and each has its own key.

## 6b. Operator-surface quality

The page for linking keeps its one task. Only when a phone offers both choices does it show the second key and say in two sentences what each choice opens. No number of a record, no route and no name of a setting is on it. Agent proposes, operator approves: the owner chooses and approves on the phone; the page approves nothing.

## 6c. Delight the user

The person scans once, chooses, compares one key and is done. The pictures come from a real browser with an invented agent and a stand-in for the phone. The code in them is a throwaway code of that agent.

1. Clear visual hierarchy: what is offered, the steps, the code and under it the two keys.
2. One obvious next action: choose on the phone.
3. Calm spacing and type: the same two cards as before.
4. No internal ids or raw formatting: two keys that both screens show, each under a heading in plain words.
5. On a phone everything stands in one column and nothing runs out of the page.

The code is on the screen and a phone asks. Narrow window

- Before: upgrades/side-effects/shots/one-yes-for-a-linked-computer/before-390.png

![Before: The code is on the screen and a phone asks. Narrow window](shots/one-yes-for-a-linked-computer/before-390.png)

- After: upgrades/side-effects/shots/one-yes-for-a-linked-computer/after-390.png

![After: The code is on the screen and a phone asks. Narrow window](shots/one-yes-for-a-linked-computer/after-390.png)

The code is on the screen and a phone asks

- Before: upgrades/side-effects/shots/one-yes-for-a-linked-computer/before-1280.png

![Before: The code is on the screen and a phone asks](shots/one-yes-for-a-linked-computer/before-1280.png)

- After: upgrades/side-effects/shots/one-yes-for-a-linked-computer/after-1280.png

![After: The code is on the screen and a phone asks](shots/one-yes-for-a-linked-computer/after-1280.png)

## 7. Multi-machine posture

The yes counts on the machine that showed the code. Its link and its key records travel to the other machines as today, and so does the end.

## 8. Rollback cost

Reverting the commit removes the new address and the page’s second key. Computers approved this way keep working, because their rights stand in the lists that exist today.

## Conclusion

One yes on the phone can open documents, dashboard and conversations on a computer, all or nothing, as soon as the app offers it. Until then nothing looks different. With the first version of the app that asks for it: one scan, one yes, then document, dashboard and conversations opened on the same computer, and Forget, after which all three must be refused.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A half-written yes is looked at once a minute and ends as approved or taken back. A finished record is dropped after seven days. The offer of a code ends after five minutes.

## Evidence pointers

tests/e2e/documents-link-boundaries.test.ts, tests/integration/documents-link.test.ts, tests/unit/documents-link-words.test.ts, tests/unit/mobile-session-terminal.test.ts. With the first version of the app that asks for it: one scan, one yes, then document, dashboard and conversations opened on the same computer, and Forget, after which all three must be refused.

## Seen before

- **Tried by hand:** all seven new cases of the end-to-end file and the three new unit cases, each in its own process, with invented data.
- **Tried with a real browser on the real server code:** two keys on the page, one yes, the document opens, the dashboard opens without the PIN, conversations open without a second setup; Forget ends all three; “Documents only” opens nothing else. The phone was a stand-in with test keys.
- **Tried with the coming version of the phone app in a simulator and a real browser,** on 27 December 2026, on one invented agent: two computers with one yes for all three, one of them with the first answer held back, which the app then asked for again without a second approval, and one computer with “Documents only”. The agent held one approval per yes, and after Forget none of the three computers had a right left.
- **An older agent:** the same yes sent to an agent with older code is refused and creates nothing.
- **Found by the two readers and repaired:** a yes that was finished after a restart never reached the page; a new code after a failed one carried used-up keys; a computer forgotten on another machine in the middle of a yes would have been taken for approved; the second pass compared only names, not keys and approvals.
- **The way through the dashboard:** a computer that was sent here from the dashboard gets the same offer. After one yes for all three the dashboard opens by itself. After “Documents only” the page does not ask the phone for more; it shows a button.
- **Two tabs in one browser:** a tab that lost its code can no longer replace the conversations key of the tab that was approved. The mark of an offer belongs to one code and ends with it.
- **Limit:** a computer whose yes was finished while its page had already given up stays in the phone’s list and can be forgotten there. The page shows a new code.
- **Limit:** each computer linked this way counts as two of the ten browsers one machine allows.
- **Limit:** if the record of the approvals is damaged, the phone reads “try again” for this way, while “Documents only” goes on working.

## Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named nine points; all are answered here.

- **Five minutes to answer.** It is the time in which the owner compares the key on two screens, one beside the other. Who needs longer asks for a new code with one press, and nothing is lost by it. The time stands once in the code and is the same in the offer the phone shows.
- **Thirty days.** This is the limit every linked computer has today. The change takes it over and does not widen it, because the new yes opens more than the old one. A longer time is the owner’s decision and no part of this change.
- **Two of ten browsers.** The limit of ten is the setting that exists and counts keys that can sign. A computer linked this way has two such keys, just as it has today when the three approvals are given one after the other. The person reads which limit was reached.
- **The record goes after seven days.** Only the working record goes, which answers a repeated question of the phone. Who approved, when, until when, and the signed request itself stay in the list of devices and in the signed team log for as long as those keep them.
- **Face ID and the build of the app.** The phone’s key is the one that every approval of the owner uses today; which check of the person guards it is decided by the phone. The build is part of the signed lines so that the record names the program that showed the terms. Only a yes from another build than the one that was asked is refused, not another build as such.
- **A look that repeats.** Once a minute, and only for a yes that is half written. One pass is a few local writes, without a model and without the network. The number is held down by the number of codes one address may ask for and by the five minutes to answer. It ends as approved or taken back with the first write that succeeds. A last attempt would leave a right half open for good.
- **Steps of maturity.** The line in the record says why the ladder for decisions of a model does not fit: none is made here. The change is on with the installation; its first real use is named under what is measured, with the refusals after Forget.
- **The phone’s half.** It is another program with its own release, and its text to sign is agreed word for word in the specification. Until it asks, no computer gets an offer. The record claims proof for the agent and the page only, and says that the phone was a stand-in.
- **The simplest way that holds.** Without the record that is written first, a stop between the three writes would leave a computer with one right and without the others, or a phone that never learns the outcome. One record and one look for it replace a repair in each of the three lists. The three lists themselves are the existing ones.

## Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 27 December 2026, read on fc0588fa879b503079f26bdfcb71e030ac42019b and carried to head c4566e7c73152ccc44a0adfe76a7ed5ee45a24da

- The second reader, echo-identity-and-security-levels, confirms the pass for the commit on the repaired sign-in page: the same source and test lines; the specification keeps both the choice of documents only and the rule for an open page.
- The second reader, echo-identity-and-security-levels, gives CODE PASS too; that session read the page’s part last and for both.
- **Pictures reviewed (c1-onetap):** before-390.png, after-390.png, before-1280.png, after-1280.png; opened by the reviewer, echo-no-security-stalls, not the author, on 27 December 2026: both codes stand under their own heading, nothing is cut or overlaps, only invented data.
- First reading: a yes that was finished only after a restart never reached the page, and a new code after a failed one carried keys the agent refuses for good. Both are repaired, each with a case.
- Second reader: a computer forgotten on another machine in the middle of a yes would have been taken for approved. The agent now asks for exactly this link, still bound, before and after it writes the event.
- Second reader: the second pass over the stored devices compared too little. It compares key, address, who approved and when, the end and the grant now.
- Second reader: a page loaded again while a yes was half written asked for another code and missed the answer. It goes on with the same code, the same keys and the same deadline now; after the deadline it gets new keys.
- First reader: an offer that was refused or ran out no longer keeps such a page on the old code. A case moves the clock past the time to answer, while the code still lives.
- After these readings one line of a test changed: the folder it makes is removed with the safe helper of this repository.
- After the reading three test files changed, five lines in and one out: the named list of owner-only addresses, a made-up record folder and a clock that a test moved. Both readers compared the new head and keep their CODE PASS.
- After that the change was put on the sign-in page that opens with the phone, and both readers read the joined head. Second reader: a tab that lost its code could replace the conversations key of the tab that was approved, and the mark of an offer outlived its code. The first reader took the pass back for it. Both are repaired, with a case, and both readers gave their CODE PASS on the new head.
