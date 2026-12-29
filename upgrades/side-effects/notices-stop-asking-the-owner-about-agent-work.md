# Three notices no longer ask the owner about agent work: side effects

**Change class:** correction — corrects: observed: notices asked the owner to look at or decide things that only the agents could settle — surface: the daily list of the fault-report sorting, the entry after the last reminder to another agent, and the entry about a session that waits at a prompt

Tier 1. Runtime file: src/commands/server.ts, src/feedback-factory/triage/FeedbackTriageService.ts, src/monitoring/CollaborationRedriveEngine.ts, src/monitoring/PermissionPromptAutoResolver.ts. Test file: tests/unit/CollaborationRedriveEngine.test.ts, tests/unit/feedback-factory/triage-service.test.ts, tests/unit/permission-prompt-auto-resolver.test.ts, tests/unit/permission-prompt-resolver-abstention-silent.test.ts.

- **Harm removed.** Three programs asked the owner about agent work. Counted on 28 December 2026 among the unread notices since 5 December: 23 lists from the sorting, 18 entries about unanswered reminders, 62 entries about a waiting session that did not say which session. None of them was something only the owner could settle.
- **Smallest change.** One block taken out of a list, two texts, and one field on an existing entry. No new setting, address, store or service.
- **Left out on purpose.** Approvals that need the PIN, the recommendation to switch a sorting step on, and the entries of the fixing program are still listed for the owner. How often reminders go out, their limit, and when a waiting session is reported are unchanged.
- **Over-block and under-block.** Over-block and under-block: which notices still reach the owner.
- **Failure.** If an entry cannot be written, the program goes on, as before.
- **Does the server wait?** Nobody waits longer. The change alters texts, one list and one field; it adds no reading and no call.
- **Layer and authority.** None is added and none is taken away. No approval, limit or right changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes its own entries, as before. Nothing new is sent between machines. An older machine goes on writing the old texts until it has this version.
- **External surfaces.** The daily list of the fault-report sorting and two kinds of entry in the list of notices.
- **Rollback.** Reverting the commit brings back the old texts and the old list. Nothing is stored in a new form. The record of the daily list no longer has the field “extra”; “items” counts all entries shown.
- LIVE: on with the installation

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

## Framework generality

The agent writes notices about its own work. Three programs wrote them as if the owner had to act: the sorting of fault reports, the reminders to other agents, and the watcher for sessions that wait at a prompt. None of the three depends on which program runs a session.
