# Several notices about stuck sessions keep their own words

## What Changed

A notice about several background sessions now lists each one with its own cause. A real question about one of them stays in it. A failed automatic restart is reported as a fact.

## What to Tell Your User

Read each line for itself. If one of them asks whether to restart a session, that is a real choice; the other lines ask nothing of you unless they say so.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The log of the watchers was counted by day, kind and number of sessions, without reading a text: four joined batches on 22 December 2026, all from lost connections, one sent, two kept quiet and one that failed to send. The full green run was made on head a255df3d. The sealed change agrees with that head in every file under src and tests; since then only the two texts of the spec silently-stopped-trio changed. The cases compare the whole joined text. One runs two real watchers through the shipped wiring, one with a failed restart and one with restarts switched off: the message holds exactly one question, the right one. Others cover two watchers on one session in both orders, a repeat from one watcher, and a batch of 61 notices that is cut between whole notices with the question at its end. That batch is answered once as sent, once as kept quiet and once as failed, and each part records its own result. After the test runs were started only the spec and its plain overview changed; no code and no test changed.
