- **Harm:** the owner can say in advance "It's one of my agents", so that the pairing finishes by itself. The server kept that tap only in memory. After a restart it was gone, and the owner was asked after all. The buttons of a "Finish" question that was already open died with the same restart: a tap answered "expired", and the question did not come again in Telegram. New versions are installed several times a day, so an owner in the middle of a pairing can meet this.
- **Smallest change:** the file that remembers the topic of an invitation now also remembers which owner tapped. After a start the server repeats that tap through the same function as the button. A "Finish" question that still waits is asked once more, one minute after the start, with new buttons. Pairing files are not editable in the file editor. No setting, no new file, no secret on the disk.
- **Left out on purpose:** the same choice made on the dashboard is still forgotten at a restart; then the ordinary question comes. The "Approve" side is unchanged, because its secret must not be written to the disk; it already asks the owner to send the invitation again.

# Side-Effects Review — Group: a restart no longer forgets what the owner tapped while pairing

**Version / slug:** `group-tap-kept`

**Change class:** correction — corrects: observed: on 2026-12-27 the installed version 1.3.2827 was read before a real pairing, and it forgets the owner's "It's one of my agents" tap and every open "Finish" button at a restart — surface: the owner who pairs two agents is not asked twice, and an open question does not end in "expired"

## Composition

The single member is upgrades/side-effects/tap-kept.md, with its plain record upgrades/side-effects/tap-kept.eli16.md and its release fragment upgrades/next/tap-kept.md.

## Summary of the change

The owner's "It's one of my agents" tap and the buttons of an open "Finish" question lived only in memory. The tap is now kept beside the topic of the invitation, without a secret, and an open question is asked once more per start. Tier 1.

## Decision-point inventory

`may a kept tap count after a restart` — invariant; basis: irreversible-consequence; evidence: it lets a pairing finish without another question, so it counts only when the owner, the end of the invitation and its open state are all the same as when the owner tapped.
`is a waiting question asked again` — invariant; basis: enumerable-domain; evidence: the invitation store says accepted, undecided, not ended and no second agent, and this run has not asked yet.

## What happens in both cases

Before: after a restart the advance tap was gone, and an open question answered "expired". After: the pairing finishes by itself, and an open question comes once more: "I restarted, so the buttons of my earlier question no longer work. Here it is again."

## 1. Over-block

The file editor of the dashboard refuses pairing files. Nobody is known to edit one by hand; the server writes them.

## 2. Under-block

The question is repeated after every start while it is open, so an owner who does not answer sees it again after each restart. A send that Telegram took but did not confirm is tried again a minute later, so the question can appear twice; only the newest buttons work.

## 3. Level-of-abstraction fit

The engine still decides whether an invitation may be finished. The Telegram part only repeats what the owner did and asks again. The engine and its copy in the package are untouched.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is moved, and no model call is added.

## 5. Interactions

The kept tap counts only while button taps can be proven, for the same owner as today, and for an invitation that the invitation store still holds open with the same end. A revoked, expired, used or unknown invitation, another owner, and a damaged file allow nothing. The question is looked at again right before it is sent, so one that was decided, ended or used by a second agent in that minute is not asked. If the tap cannot be saved, the confirmation says that a restart will bring the question. The alarm for a second agent stays as it is.

## 6. External surfaces

The owner can get one more Telegram message per start while a pairing waits for them, in the topic where the invitation was made. One field is added to a file that only this agent reads.

## 6b. Operator-surface quality

No operator surface.

## 6c. Delight the user

- Screenshots: no visible change — no screen changes; the owner reads the known question again with one sentence before it

## 7. Multi-machine posture

Machine-local by design, like the invitation store it belongs to: machine-local-justification: physical-credential-locality. The invitation and its key live on the machine that made it, and only that machine can finish it.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-27, on the whole text without the numbers of the test runs: 6 findings, none of them changed the code.

- The agent administers its own safeguards, a tap used again: the tap is not a one-time act. It says "finish this invitation without asking me", for as long as the invitation is open. The record is written only after a proven tap, and before it counts again the owner, the end and the open state are compared with the stores that decide. Nothing else can write it through the server.
- Bounded Notification Surface, a question after every start: right that it repeats, and that is the choice. The old buttons die with a restart, so without a new question the owner could not answer in Telegram. There is one message per invitation and start, only for an invitation another agent has accepted, and it ends with the invitation, after a day at most.
- A send that may have succeeded is tried again: a lost question would leave the pairing waiting unseen, a second one costs a glance. Only the newest buttons work, and the engine decides an invitation once.
- Judgment Within Floors, the one minute: it is the interval the existing notice after a restart uses for its next try. It gives an owner who is just answering, and Telegram, time after a start. Nothing is lost by it.
- Boundaries Come From Governance, the file editor: these files carry what an owner has allowed, so only the stores that check it may write them. No repair by hand is known.
- Every Authorization Is a Candidate Standing Grant, the dashboard: right, and left out on purpose. A choice made there is followed by the ordinary question after a restart, as today. No case has been reported; the paper of this change says it.

## Conclusion

What the owner tapped once stays valid until the invitation ends, and a question is never left with dead buttons.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. `unbounded-self-action`: closure n/a. The change adds one repetition with a fixed end: a question that cannot be sent is tried again once a minute until it is sent, decided, or the invitation ends. Once sent, it is not repeated in that run of the server.

## Evidence pointers

tests/unit/threadline/pairing-tap-after-restart.test.ts, tests/integration/pairing-invite-telegram-routes.test.ts and tests/e2e/threadline/pairing-handshake-production-path.test.ts.

## Seen before

- **Searched:** the pairing engine, both stores beside it, the Telegram part, the design document, and the open pull requests.
- **Found:** the topic of each invitation is already kept over a restart, and an invitation that waited for "Approve" already gets a notice after a restart.
- **Differs:** the design kept the advance tap in memory on purpose, because losing it only costs a tap. With several restarts a day that cost is real, so the document is changed with the code.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-27). Checked: the kept tap is written only after a proven tap of the owner; it counts after a restart only for the same owner, the same invitation and end, while the invitation is open; a failed save promises nothing; the repeated question is looked at again right before it is sent. The first reading found a second writer, the file editor of the dashboard. The file is fenced off there now, under every name it can be reached by, with a case through the real save route; the second reading passed.
Later the same day the difference that fences off the other pairing files in the file editor was read as well, and passed.
