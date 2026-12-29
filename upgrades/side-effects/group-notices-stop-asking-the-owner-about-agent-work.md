- **Harm:** three programs asked the owner about agent work. Counted on 28 December 2026 among the unread notices since 5 December: 23 lists from the sorting, 18 entries about unanswered reminders, 62 entries about a waiting session that did not say which session. None of them was something only the owner could settle.
- **Smallest change:** one block taken out of a list, two texts, and one field on an existing entry. No new setting, address, store or service.
- **Left out on purpose:** approvals that need the PIN, the recommendation to switch a sorting step on, and the entries of the fixing program are still listed for the owner. How often reminders go out, their limit, and when a waiting session is reported are unchanged.

# Side-Effects Review — Group: three notices no longer ask the owner about agent work

**Version / slug:** `group-notices-stop-asking-the-owner-about-agent-work`

**Change class:** correction — corrects: observed: notices asked the owner to look at or decide things that only the agents could settle — surface: the daily list of the fault-report sorting, the entry after the last reminder to another agent, and the entry about a session that waits at a prompt

## Summary of the change

FeedbackTriageService.composeActionList lists no held reports any more. CollaborationRedriveEngine uses one text at the limit and another for a held-back reminder. PermissionPromptAutoResolver names the session, and server.ts gives that entry the lane agent-health.

## Composition

The single member is upgrades/side-effects/notices-stop-asking-the-owner-about-agent-work.md, with its plain record upgrades/side-effects/notices-stop-asking-the-owner-about-agent-work.eli16.md and its release fragment upgrades/next/notices-stop-asking-the-owner-about-agent-work.md.

## Decision-point inventory

Which entries the daily list contains (fixed kinds, no judgment), and in which lane the entry about a waiting session is kept.

## 1. Over-block

A held report that really needed the owner would no longer be named in this list. The sorting has no such kind today: a report is held for a second look by the agents.

## 2. Under-block

Other programs still write notices that ask without need. They are not part of this change.

## 3. Level-of-abstraction fit

Simplest sound route: the program that writes the notice, so no later filter has to guess what was meant.

## Framework generality

The agent writes notices about its own work. Three programs wrote them as if the owner had to act: the sorting of fault reports, the reminders to other agents, and the watcher for sessions that wait at a prompt. None of the three depends on which program runs a session.

## 4. Signal and authority

None is added and none is taken away. No approval, limit or right changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The lane agent-health already exists and is quiet by default; an entry that is explicitly set to be pushed is still pushed. FeedbackTriageStore.markNotified has no caller in the service any more and stays in place with its own test.

## 6. External surfaces

The daily list of the fault-report sorting and two kinds of entry in the list of notices.

## 7. Multi-machine posture

Each machine writes its own entries, as before. Nothing new is sent between machines. An older machine goes on writing the old texts until it has this version.

## 8. Rollback cost

Reverting the commit brings back the old texts and the old list. Nothing is stored in a new form. The record of the daily list no longer has the field “extra”; “items” counts all entries shown.

## Conclusion

A notice that asks the owner must name something only the owner can settle. These three did not. To be looked at on the first day after the installation: the unread notices written since then. No list of the sorting may name a held report, no entry about reminders may leave the decision to the owner, and every entry about a waiting session must name the session.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The reminders keep their limit. The entry about a waiting session keeps its key, so it is made as often as before.

## Evidence pointers

tests/unit/CollaborationRedriveEngine.test.ts, tests/unit/feedback-factory/triage-service.test.ts, tests/unit/permission-prompt-auto-resolver.test.ts, tests/unit/permission-prompt-resolver-abstention-silent.test.ts. To be looked at on the first day after the installation: the unread notices written since then. No list of the sorting may name a held report, no entry about reminders may leave the decision to the owner, and every entry about a waiting session must name the session.

## Seen before

- **The daily list of the sorting** names only what needs the owner. Reports held for review stay in the queue of the sorting and are not listed. If nothing else is there, no list goes out.
- **After the last reminder to another agent** the entry says how many reminders were tried and that no further one goes out by itself. The conversation that made the promise decides what happens next.
- **If a reminder is held back** because it repeats the last one, the entry says exactly that and does not claim that reminders have ended.
- **A session that waits at a prompt** is named in the entry. The entry is recorded for the agents and is not sent to the owner by default.
- **What the owner has to do:** nothing.

## Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named three points; all are answered here.

- **The limit on reminders.** It is not new and is not touched. The number of reminders is a fixed setting of an earlier change. What changes is what happens at the limit: the entry now says that the conversation that made the promise decides, so a judgment follows where before the owner was asked.
- **An entry about a waiting session can still be pushed.** By default it is not. It is pushed only if somebody sets that for this kind on purpose. Taking that choice away would be a new rule about notices and belongs in a change of its own, if it is ever needed.
- **The look after the installation needs an owner.** It has one: Needs You makes it on the first day with this version and has entered it on the list of owed looks.

## Second-pass review

**Reviewer:** echo-codex-builder-two, not the author
**Verdict:** CODE PASS on 28 December 2026, by reading; read on 79f5d7dcff4ee273da2203cd3538f5c88959094a; carried unchanged onto the present base as 8c452aa2cfa78573e620c32c078c4e10dec9e84a

- First reading: two changes asked for. The line that keeps the entry about a waiting session quiet had no test, and the entry about reminders said they had ended even when one was only held back.
- Second reading: the test runs the actual block of the server, and the two paths tell attempts at the limit from a held-back repetition. Both have a case.
- No consumer of the dropped field “extra” was found in the code of the feedback or the server. Leaving markNotified in place is fine.
- The lane is quiet by default; an entry explicitly set to be pushed is still pushed.
