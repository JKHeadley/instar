# One backup a night goes to another computer of the same agent: side effects

**Change class:** capability — ladder: not applicable: a background copy between two machines the owner paired, it does nothing with one machine, a machine can be set to take none, and a revert takes it away

Tier 1. Runtime file: src/core/BackupSecondCopy.ts, src/core/backupSnapshotJob.ts, src/core/backupSnapshot.worker.ts, src/core/jobFilesForBackup.ts, src/core/MeshRpc.ts, src/core/meshVerbFenceClass.ts, src/commands/server.ts, src/server/routes.ts, src/scaffold/templates.ts. Test file: tests/unit/backup-second-copy.test.ts, tests/integration/backup-second-copy-routes.test.ts, tests/integration/backup-snapshot-worker.test.ts, tests/unit/identity-piece2d-fence-lease-routing.test.ts.

- **Harm removed.** Every backup of an agent lies on the computer it was made on. When that computer is lost, the backups are lost with it, and the other computer of the same agent holds only what is shared between them anyway.
- **Smallest change.** One snapshot a night to one paired computer, with the snapshot code, the worker, the signed channel and the encryption that exist. No outside service, no new key, no question to a person.
- **Left out on purpose.** A target outside the own computers, opening a copy by itself as a test, a copy for people with one computer, and files outside the state folder.
- **Over-block and under-block.** A computer that is busy with tests every night at the time of the look keeps no copy that night; the agent asks the next computer or tries again later.
- **Failure.** Every failure leaves the older copies in place and is named in the log and, for a refused offer, in GET /backups. The next night tries again.
- **Does the server wait?** No. Packing, checking and unpacking run in the backup worker. The server only looks every 15 minutes and hands on pieces of half a megabyte.
- **Layer and authority.** None new for a person. The new route is behind the same sign-in as the restore. Pieces go only to the machine that was asked. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is the change: each machine sends its own snapshot to one other active, paired machine of the same agent, over the signed channel. A machine marked as removed gets nothing. A machine can be set to take no copies and still sends its own; with backups switched off it does neither.
- **External surfaces.** One field in GET /backups, one new route, one new command between machines, one paragraph in the guide of the agent. Backups now also hold hooks somebody wrote for the agent.
- **Rollback.** Revert the commit. Copies already kept stay as files under backups and can be removed by hand; no other code reads them.
- LIVE: on with the installation; it does nothing for an agent with one machine

## Seen before

- **Searched:** the plan for an off-machine copy, the snapshot code and its worker, the ways files travel between machines, and other changes that touch them.
- **Found:** a plan that was never built, with an outside target and a key of its own. The snapshot worker, the sealed sending of secrets and the pulling of app pictures in pieces exist.
- **Differs:** the plan is replaced by the smaller form, and its page says what fell away.

## Constitution check

One completed run, 113 standards, eight possible points, all answered here. The last changed the wording of the conclusion.

- **Why one copy a night, and to one machine?** It is the smallest form that ends the harm, and a snapshot is large for the line between two homes. A machine that cannot take it hands the turn to the next one. More copies can follow when the size and time of the first real ones are known.
- **Can three bad snapshots push out the last good one?** A copy counts only when every file has the content it had when the snapshot was made. If the agent's own files are already wrong, no copy can know it; the snapshots on the machine itself reach further back, and stay.
- **May a pattern keep a whole hook out?** It is the rule that job programs already have. A credential in a copy is the greater harm, the file stays where it is, and the number of files left out is shown.
- **Did an owner allow the transfer?** The owner paired the two machines as one agent. They already share its secrets, sessions and pictures over the same channel. A machine can be set to take no copies, or to send none either.
- **Can the offers go on for ever?** A pack is made at most once in 20 hours. It is offered every quarter of an hour until a machine has taken it, for 20 hours at most, and then thrown away. An offer to a busy machine is one short question.
- **Do the repeated offers settle?** Yes: each pack ends with a copy on another machine or after those 20 hours. A broken fetch goes on where it stopped and starts no second one.
- **Who may open a copy?** Whoever may restore a backup on that machine today. The new way stands behind the same sign-in and gives no reading of its own: it only puts the copy among the ordinary backups.
- **Does losing one machine never lose a backup now?** No, and the conclusion no longer says so. A copy exists once one night found room and time on the other machine, and the agent can say when that was.

## Framework generality

The same for every engine: the server makes, sends and keeps the copy.
