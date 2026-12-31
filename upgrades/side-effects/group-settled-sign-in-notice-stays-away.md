- **Harm:** old sign-in notices came back into the owner’s list on 31 December 2026, right after the computer had repaired those accounts by itself. They asked the owner to finish something that was already done.
- **Smallest change:** one rule in the server. A sign-in notice that names an account is now held against that account alone. It ends when the account is read as working again on that computer, and the computer’s own setting says that it repairs by itself.
- **Left out on purpose:** closing the old notices themselves. Another change in work does that at its source. Closing one by hand can post into the owner’s chat, and the record would say that the owner did it.

# Side-Effects Review — Group: a sign-in notice goes away once the account it names works again

**Version / slug:** `group-settled-sign-in-notice-stays-away`

**Change class:** correction — corrects: observed: on 31 December 2026 old sign-in notices came back into the owner’s list right after the computer had repaired those accounts by itself — surface: the list of what needs the owner

## Summary of the change

`repairAnswers` in src/server/needsRoutes.ts decides whether a sign-in notice is still open. Until now it judged only the computer. A notice that names an account now has one exact key, its own `conditionKey` with account and computer. It is covered when the accounts answer holds exactly one entry of that account on that computer, with status `active` and no other login in its place. It is also covered, as before, when the accounts page names this same account’s sign-in as the agent’s work. Both need the setting `unattended` and a computer read without a gap. A notice that names no account is judged by its computer, as before.

## Composition

The single member is upgrades/side-effects/settled-sign-in-notice-stays-away.md, with its plain record upgrades/side-effects/settled-sign-in-notice-stays-away.eli16.md and its release fragment upgrades/next/settled-sign-in-notice-stays-away.md.

## Decision-point inventory

Whether a sign-in notice is left out of the owner’s list — invariant; basis: enumerable-domain; evidence: the facts are fields of answers already read (computer read or not, setting `unattended` or not, account listed once or not, status `active` or not, another login in its place or not, sign-in marked as agent work or not), and every other value shows the notice.

## 1. Over-block

An account that reads as active but lost its sign-in a moment ago is left out until the next look at it. The accounts page reads the same answer. While the computer cannot be read, the last good answer holds for up to half an hour. An account that waits, is unknown or is not listed keeps its notice.

## 2. Under-block

A notice for an account that waits for another person is shown: no record says yet whom it waits for. Until now it could be covered by another account’s open sign-in on the same computer; that no longer happens.

## 3. Level-of-abstraction fit

Simplest sound route: the server’s list, because it alone holds the notice, the accounts and the setting side by side.

## Framework generality

The answer comes from the agent’s own server. It is the same whichever program runs a session.

## 4. Signal and authority

No new right. The rule only leaves out a line; it signs nothing in and closes nothing. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The earlier rule for a failed read stays first: a gap uses the last good answer for at most half an hour. A computer whose setting is not `unattended` takes away an earlier yes at once, and so does an account that no longer works.

## 6. External surfaces

`GET /needs` leaves out the notice of an account that works again. The check list for the filter, `GET /needs/owner-admission/replay`, names it as hidden with the reason.

## 7. Multi-machine posture

Each notice names its account and its computer, and the rule asks that computer’s own answer and setting. A notice that stands for several accounts goes away only when each of them is covered. The small record of the last good answer now also holds the inner name of the account beside that of the computer and the time. It holds no address and no key.

## 8. Rollback cost

Revert the commit. The older version reads the small record too and drops the entries it does not know.

## Conclusion

A repair that worked should make the owner’s list shorter, not longer. To be looked at after the installation, on the owner’s own list in the browser and in the Mac app: the notice for the repaired accounts is gone, and the list still says what it could not read. Before the change, the old and the new rule were run side by side on the real answers of that morning: the new one leaves out the notice whose accounts work again and keeps the one for an account that is still signed out.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts nothing and repeats nothing.

## Evidence pointers

tests/integration/needs-owner-admission-replay-fidelity.test.ts, tests/e2e/needs-read-alive.test.ts. To be looked at after the installation, on the owner’s own list in the browser and in the Mac app: the notice for the repaired accounts is gone, and the list still says what it could not read. Before the change, the old and the new rule were run side by side on the real answers of that morning: the new one leaves out the notice whose accounts work again and keeps the one for an account that is still signed out.

## Seen before

- **Hiding a sign-in notice** of a computer that repairs by itself is in use today. It worked only while an account there still asked for a sign-in.
- **The half hour of patience** when a computer cannot be read for a moment stays as it is, and holds for a settled account too.
- **The account in the notice** is the same key that opens the right account today when the owner taps the notice.

## Constitution check

The check was run twice on 31 December 2026, each time against 113 standards, and both runs were completed. The run on the first form of this change named two points, the run on the final text named three; all are answered here. The half hour was named both times.

- **“Settled” although an account may still be signed out (first form).** Right, and changed. The first form judged the whole computer. Now each notice that names an account is held against that account alone. Waiting, unknown and unlisted accounts keep theirs; a test holds each of these.
- **The last good answer hides a notice while the computer cannot be read.** True, and a limit of this change: an account that worked a moment ago can lose its sign-in during such a gap, and its notice then shows up to half an hour late. The list names the unread computer during that time. The first good answer decides at once.
- **The half hour itself.** This change does not set it; it is the limit the list already uses for a computer that cannot be read. It is not proven to be the best length. A longer outage shows the notice again although the account may be fine.
- **The look after the installation.** It can only be done then. It is a recorded promise of the session that built this, for the day of the installation.

## Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the difference on 31 December 2026.

**Verdict:** CODE PASS on 31 December 2026 on head 9363ba93f21edbbac91d64b87321c727c9a6a976. Two earlier forms were returned, and both returns changed the code.

1. First return: one answer for a whole computer could cover an account that still waits. The rule now asks for the account named in the notice.
2. Second return: an open sign-in of one account could still cover the notice of another on the same computer. A named notice now has one exact key, for agent work, for recovery and for the half hour of patience.
3. A name that does not fit the computer stays visible, and every part of a folded notice must qualify.
4. Remark, not blocking: the comment above the small record still says that only computer names and times survive. The inner name of the account is there too; section 7 says so.
5. The reviewer read the difference and the cases. The reviewer did not run the tests.
