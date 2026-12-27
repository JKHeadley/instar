# One yes on the phone opens documents, dashboard and conversations on a computer: side effects

**Change class:** capability — ladder: not applicable: one path of an existing approval, with no decision that a model makes

Tier 1. Runtime file: src/server/computerConsent.ts, src/core/computerConsentText.ts, src/server/documentLinkRoutes.ts, src/server/linkedDashboard.ts, src/server/mobilePairingRoutes.ts, src/server/middleware.ts, src/server/AgentServer.ts, src/core/MobileDeviceKeys.ts, src/data/awareness/instar-documents.md, docs/specs/instar-document-viewer.md, docs/specs/instar-document-viewer.eli16.md, dashboard/docs/doc-page.js, dashboard/docs/doc-page-model.js. Test file: tests/e2e/documents-link-boundaries.test.ts, tests/integration/documents-link.test.ts, tests/unit/documents-link-words.test.ts, tests/unit/mobile-session-terminal.test.ts.

- **Harm removed.** A person who wants to work with the agent on a computer has to pick up the phone three times. Seen on 26 December 2026 with a real browser: scan for documents, a second approval for the dashboard, a third for conversations. A fault was found on the way: after a code that ended badly the browser sent the same key again, which the agent refuses for good.
- **Smallest change.** One agreed text of fourteen lines, one new address for the yes and one record of it. The three rights themselves are the ones that exist already.
- **Left out on purpose.** The phone’s half comes with the next version of the app. Passwords, keys, the PIN and pairings keep their own proof. Members and guests get nothing new.
- **Over-block and under-block.** Over-block and under-block: when the one yes is refused.
- **Failure.** If something cannot be written, nothing stays open: what was written is taken back and the phone is told to show a new code. If it cannot be told yet, the phone reads “try again” and the agent finishes or undoes it within a minute.
- **Does the server wait?** Nobody waits longer. Phones of today link documents as before. The page sends one more small request while the code is already being made.
- **Layer and authority.** The owner decides on the phone, for one computer and at most 30 days. The page proves its keys and asks; the agent never approves by itself. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The yes counts on the machine that showed the code. Its link and its key records travel to the other machines as today, and so does the end.
- **External surfaces.** The page looks as today until a phone that knows both choices has scanned. Then the opening text and the last step say what the two choices open, and each has its own key.
- **Rollback.** Reverting the commit removes the new address and the page’s second key. Computers approved this way keep working, because their rights stand in the lists that exist today.
- LIVE: on with the installation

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

## Framework generality

Today a computer needs three approvals: the link for documents, one more for the dashboard and one more for conversations. This is the agent’s and the page’s half of one approval for all three. The other half is a coming version of the phone app.
