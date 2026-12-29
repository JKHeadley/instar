- **Harm:** when the session of an exchange with another agent had failed, its empty window could stay behind. The program only asked whether the window exists, so it took the session for a running one. The letter could not be put in, and the next start tried to go on with a conversation that does not exist, which left the next empty window. Seen on 28 December 2026.
- **Smallest change:** one more question at the place that already asks whether the session is there.
- **Left out on purpose:** nothing is ended or removed, and a session that runs is treated as before.

# Side-Effects Review — Group: a letter does not go to a session that has ended

**Version / slug:** `group-a-letter-does-not-go-to-a-session-that-has-ended`

**Change class:** correction — corrects: observed: a session that had failed was still taken for a running one, so a letter from another agent was sent into it and could not be put in — surface: letters from other agents

## Summary of the change

sessionAlive in ThreadResumeMap.ts asks tmux whether the program in the window has ended, after it has asked whether the session exists. Only a clear yes makes the entry count as gone.

## Composition

The single member is upgrades/side-effects/a-letter-does-not-go-to-a-session-that-has-ended.md, with its plain record upgrades/side-effects/a-letter-does-not-go-to-a-session-that-has-ended.eli16.md and its release fragment upgrades/next/a-letter-does-not-go-to-a-session-that-has-ended.md.

## Decision-point inventory

Whether a letter goes into the known session or into a new one: the session exists and its program has not ended.

## 1. Over-block

A session whose front window has ended while another one works is taken for ended. The program starts one window for each session, so this needs a hand.

## 2. Under-block

If tmux does not answer within a second, the session counts as running, as before, and the letter may go into an empty window.

## 3. Level-of-abstraction fit

Simplest sound route: the question stands in the one place that both the routing of letters and the keeping of entries use.

## Framework generality

When another agent writes, the letter goes into the session that already works on this exchange. If there is none, a new one is started for it.

## 4. Signal and authority

It gives no new authority. It ends nothing and deletes nothing. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The limits on how many sessions may be started, and for whom, are asked as before when a new one is needed.

## 6. External surfaces

Letters from other agents. No page and no message to a person.

## 7. Multi-machine posture

Each machine asks only about its own sessions. No record that machines share is changed.

## 8. Rollback cost

Reverting the commit brings back the question for the window alone. Nothing is stored.

## Conclusion

The empty window of a failed session no longer counts as a running session. To be looked at after the installation: whether the message “No conversation found” still comes up again and again for the same exchange with another agent.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One question for each letter, limited to one second. Nothing is repeated.

## Evidence pointers

tests/unit/threadline/ThreadlineRouter-warm-session.test.ts. To be looked at after the installation: whether the message “No conversation found” still comes up again and again for the same exchange with another agent.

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

## Second-pass review

**Reviewer:** echo-claude-builder-four, not the author
**Verdict:** CODE PASS on 28 December 2026, tried by the reader with a real tmux; read on 2ed527f44d18bbfbfe610a60a42478041ec2f493

- Tried by the reader against a real tmux on a socket of its own, with invented entries whose conversation file is missing: a live session gives the entry back, also with a second pane beside it; a dead pane gives nothing, while the code before still gives the entry back; a name that is only the beginning of another one gives nothing.
- The time limit and the unreadable pane were read, not tried against a real tmux. The invented cases cover the unreadable one.

Laid on a newer release as c75e9a5fa76cf1a557c25903db9467f33f365c55: its added and removed lines equal those that were read, compared by program.
