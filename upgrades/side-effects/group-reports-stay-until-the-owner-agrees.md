# Side-Effects Review — Group: reports stay on the machine until the owner agrees

**Version / slug:** `group-reports-stay-until-the-owner-agrees`

**Change class:** correction — corrects: observed: On 26 December 2026, setup and delivery disagreed about when reports could leave a machine — surface: feedback delivery and setup

1. **Harm:** on 26 December 2026 the greeting of the setup and the sending of reports did not say the same about when a report may leave the machine.
2. **Smallest change:** the sender reads the owner's decision before each attempt, and sends a fixed summary instead of the report. The greeting says exactly this, in both places that carry it.
3. **Left out:** the question to the owner and a cleaned text of the report; both are changes of their own.

## Composition

The single member is upgrades/side-effects/group-reports-stay-until-the-owner-agrees.md, with its plain record upgrades/side-effects/reports-stay-until-the-owner-agrees.eli16.md and its release note upgrades/next/reports-stay-until-the-owner-agrees.md.

## Decision-point inventory

`whether a report may leave the machine` — invariant; basis: enumerable-domain; evidence: the decision is a yes with a date or it is not, and everything else means no.

## 1. Over-block

Until the owner can be asked, installations with this update keep their reports local, also where the owner would agree. That is intended. Only reports made after the permission can be sent; earlier ones and reports with a number of the old form stay on the machine for good, because a free text could travel in that field.

## 2. Under-block

The decision is read from a file on the machine. A program that may write any file there could write it too; this change does not protect against that. An installation without this update still sends as before. The number of the running version of Node still goes along in the header of the request.

## 3. Level-of-abstraction fit

The check stands in the one part that sends reports, before both places that send: the first attempt and the repeat.

## 4. Signal vs authority

The decision is the owner's. Neither a setting nor a mark on the report can replace it. See docs/signal-vs-authority.md.

## 5. Interactions

The repeat of unsent reports skips what may not be sent and does not count it as an attempt. Reports that stay share the list with the others; the list has a fixed size, as before, so old ones drop out at its end. A receipt can still speak of a later attempt while the report stays on the machine; the change that brings the question puts those words right.

## 6. External surfaces

The people who receive reports get a fixed summary instead of the text, and nothing before a yes. An address other than the ordinary one gets nothing, and a redirection is refused. A person who sets up an agent reads the new sentence in the greeting.

## 6b. Operator-surface quality

No button and no page. One sentence of the greeting is new.

## 6c. Delight the user

The first sentence a person reads about reports is true.

- Screenshots: no visible change — no page of the dashboard or the app differs; one sentence of the text greeting does.

## 7. Multi-machine posture

Machine-local by design: each machine reads its own copy of the decision, and a machine without one sends nothing. The change that brings the question also carries the decision to the other machines.

## 8. Rollback cost

Revert the commit only with the sending of reports switched off, because the earlier program sends without asking. No stored form changes. Existing copies of the greeting are not rewritten; the setup reads it from the package.

## Framework generality

The sender belongs to the server and is the same for every engine of a session (claude-code, codex-cli, gemini-cli).

## Self-action

unbounded-self-action: no timer or job is added.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; the existing repeat skips a report that may not be sent.

## Seen before

- **Searched:** the calls of the sender in the source, every place that carries the greeting, and the tests that describe what is sent.
- **Found:** two places that send and two that carry the greeting.
- **Differs:** all four are changed together, so that they say and do the same.

## Constitution check

One completed run on 26 December 2026, 113 standards, five possible points.

- **Know Your Principal.** This change only reads the decision. The change that brings the question writes it after the owner's verified answer. Until then there is none, so an installation with this update sends nothing.
- **An irreversible act follows its durable cause.** The report is written to the list after the first attempt. That is older than this change and left as it is: a crash in between can lose the note that it was sent.
- **Judgment Within Floors.** Reports with a number of the old form stay on the machine. Intended: a free text could otherwise travel in that field.
- **Accepted Intake Must Drain.** Reports that may not be sent stay in the list. It has a fixed size, as before, and is a record on the machine, not a promise to send.
- **Migration Parity.** Existing copies of the greeting are not rewritten; the setup reads it from the package.

## Second-pass review

**Reviewer:** Echo's session for No Security Stalls, not the author. Its verdict on the sealed commit is given with the hand-in.
