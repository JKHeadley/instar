# A restart no longer forgets what the owner tapped while pairing: side effects

**Change class:** correction — corrects: observed: on 2026-12-27 the installed version 1.3.2827 was read before a real pairing, and it forgets the owner's "It's one of my agents" tap and every open "Finish" button at a restart — surface: the owner who pairs two agents is not asked twice, and an open question does not end in "expired"

Tier 1. Runtime files: src/threadline/PairingInviteTelegram.ts, src/threadline/PairingTopicStore.ts, src/server/routes.ts and src/server/fileRoutes.ts. Test file: tests/unit/threadline/pairing-tap-after-restart.test.ts, tests/integration/pairing-invite-telegram-routes.test.ts and tests/e2e/threadline/pairing-handshake-production-path.test.ts.

- **Harm removed.** The owner can say in advance "It's one of my agents", so that the pairing finishes by itself. The server kept that tap only in memory. After a restart it was gone, and the owner was asked after all. The buttons of a "Finish" question that was already open died with the same restart: a tap answered "expired", and the question did not come again in Telegram. New versions are installed several times a day, so an owner in the middle of a pairing can meet this.
- **Smallest change.** The file that remembers the topic of an invitation now also remembers which owner tapped. After a start the server repeats that tap through the same function as the button. A "Finish" question that still waits is asked once more, one minute after the start, with new buttons. Pairing files are not editable in the file editor. No setting, no new file, no secret on the disk.
- **Left out on purpose.** The same choice made on the dashboard is still forgotten at a restart; then the ordinary question comes. The "Approve" side is unchanged, because its secret must not be written to the disk; it already asks the owner to send the invitation again.
- **In both cases.** Before: after a restart the advance tap was gone, and an open question answered "expired". After: the pairing finishes by itself, and an open question comes once more: "I restarted, so the buttons of my earlier question no longer work. Here it is again."
- **Over-block.** The file editor of the dashboard refuses pairing files. Nobody is known to edit one by hand; the server writes them.
- **Under-block.** The question is repeated after every start while it is open, so an owner who does not answer sees it again after each restart. A send that Telegram took but did not confirm is tried again a minute later, so the question can appear twice; only the newest buttons work.
- **Layer and authority.** The engine still decides whether an invitation may be finished. The Telegram part only repeats what the owner did and asks again. The engine and its copy in the package are untouched. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The kept tap counts only while button taps can be proven, for the same owner as today, and for an invitation that the invitation store still holds open with the same end. A revoked, expired, used or unknown invitation, another owner, and a damaged file allow nothing. The question is looked at again right before it is sent, so one that was decided, ended or used by a second agent in that minute is not asked. If the tap cannot be saved, the confirmation says that a restart will bring the question. The alarm for a second agent stays as it is.
- **Multi-machine posture.** Machine-local by design, like the invitation store it belongs to: machine-local-justification: physical-credential-locality. The invitation and its key live on the machine that made it, and only that machine can finish it.
- **External surfaces.** The owner can get one more Telegram message per start while a pairing waits for them, in the topic where the invitation was made. One field is added to a file that only this agent reads.
- **Rollback.** Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-27, on the whole text without the numbers of the test runs: 6 findings, none of them changed the code.

- The agent administers its own safeguards, a tap used again: the tap is not a one-time act. It says "finish this invitation without asking me", for as long as the invitation is open. The record is written only after a proven tap, and before it counts again the owner, the end and the open state are compared with the stores that decide. Nothing else can write it through the server.
- Bounded Notification Surface, a question after every start: right that it repeats, and that is the choice. The old buttons die with a restart, so without a new question the owner could not answer in Telegram. There is one message per invitation and start, only for an invitation another agent has accepted, and it ends with the invitation, after a day at most.
- A send that may have succeeded is tried again: a lost question would leave the pairing waiting unseen, a second one costs a glance. Only the newest buttons work, and the engine decides an invitation once.
- Judgment Within Floors, the one minute: it is the interval the existing notice after a restart uses for its next try. It gives an owner who is just answering, and Telegram, time after a start. Nothing is lost by it.
- Boundaries Come From Governance, the file editor: these files carry what an owner has allowed, so only the stores that check it may write them. No repair by hand is known.
- Every Authorization Is a Candidate Standing Grant, the dashboard: right, and left out on purpose. A choice made there is followed by the ordinary question after a restart, as today. No case has been reported; the paper of this change says it.

## Seen before

- **Searched:** the pairing engine, both stores beside it, the Telegram part, the design document, and the open pull requests.
- **Found:** the topic of each invitation is already kept over a restart, and an invitation that waited for "Approve" already gets a notice after a restart.
- **Differs:** the design kept the advance tap in memory on purpose, because losing it only costs a tap. With several restarts a day that cost is real, so the document is changed with the code.
