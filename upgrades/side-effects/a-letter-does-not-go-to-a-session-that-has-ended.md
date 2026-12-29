# A letter does not go to a session that has ended: side effects

**Change class:** correction — corrects: observed: a session that had failed was still taken for a running one, so a letter from another agent was sent into it and could not be put in — surface: letters from other agents

Tier 1. Runtime file: src/threadline/ThreadResumeMap.ts. Test file: tests/unit/threadline/ThreadlineRouter-warm-session.test.ts.

- **Harm removed.** When the session of an exchange with another agent had failed, its empty window could stay behind. The program only asked whether the window exists, so it took the session for a running one. The letter could not be put in, and the next start tried to go on with a conversation that does not exist, which left the next empty window. Seen on 28 December 2026.
- **Smallest change.** One more question at the place that already asks whether the session is there.
- **Left out on purpose.** Nothing is ended or removed, and a session that runs is treated as before.
- **Over-block and under-block.** Over-block and under-block: when an entry still counts.
- **Failure.** Every unclear answer keeps the behaviour of before.
- **Does the server wait?** Nobody waits. One more short question goes to tmux, the program that holds the sessions, with a limit of one second. No model is asked.
- **Layer and authority.** It gives no new authority. It ends nothing and deletes nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine asks only about its own sessions. No record that machines share is changed.
- **External surfaces.** Letters from other agents. No page and no message to a person.
- **Rollback.** Reverting the commit brings back the question for the window alone. Nothing is stored.
- LIVE: on with the installation

## Seen before

- **When the window is there but its program has ended,** the old entry no longer counts. The letter starts one new session.
- **When the session runs,** everything is as before: the letter goes into it.
- **When tmux gives no clear answer,** the session counts as running, as before.
- **One letter, one start.** The change does not add a second try.
- **Nothing is ended.** The empty window stays until the usual cleaning takes it away.
- **Limit:** only the window in front of the session is asked. A session with several windows is judged by that one.
- **What the owner has to do:** nothing.

## Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named four points. One made the conclusion more exact, three are answered here.

- **An unanswered question counts as running.** This is deliberate and the behaviour of before. Taking a running session for ended would start a second one beside it. Only a clear answer changes anything. The front window is the one in which the program of the session runs.
- **One second.** The question is a local one and is normally answered within milliseconds. It is a limit for a hanging answer, and after it everything goes on as before.
- **What the conclusion says.** Right: it promised more than was shown. It now speaks only of the empty window. The cases send a letter through the real routing and check that one new session is asked for.
- **The look after the installation.** It stands in the list of looks after installations. The repaired case itself fails on the code before and passes with the change.

## Framework generality

When another agent writes, the letter goes into the session that already works on this exchange. If there is none, a new one is started for it.
