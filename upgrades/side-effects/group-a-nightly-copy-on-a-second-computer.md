- **Harm:** every backup of an agent lies on the computer it was made on. When that computer is lost, the backups are lost with it, and the other computer of the same agent holds only what is shared between them anyway.
- **Smallest change:** one snapshot a night to one paired computer, with the snapshot code, the worker, the signed channel and the encryption that exist. No outside service, no new key, no question to a person.
- **Left out on purpose:** a target outside the own computers, opening a copy by itself as a test, a copy for people with one computer, and files outside the state folder.

# Side-Effects Review — Group: one backup a night goes to another computer of the same agent

**Version / slug:** `group-a-nightly-copy-on-a-second-computer`

**Change class:** capability — ladder: not applicable: a background copy between two machines the owner paired, it does nothing with one machine, a machine can be set to take none, and a revert takes it away

## Summary of the change

BackupSecondCopy makes the offer, serves the sealed pieces, fetches, checks, keeps three and opens. The worker has three more jobs: pack, check and open. The snapshot carries a check value per file. jobFilesForBackup() also takes hooks/custom, after the job programs and in the same room.

## Composition

The single member is upgrades/side-effects/a-nightly-copy-on-a-second-computer.md, with its plain record upgrades/side-effects/a-nightly-copy-on-a-second-computer.eli16.md and its release fragment upgrades/next/a-nightly-copy-on-a-second-computer.md.

## Decision-point inventory

Four, all by code: is it night and is there no copy yet; does this computer take the offer; is the copy whole; which copy goes.

## 1. Over-block

A hook or program with something that looks like a key stays out of the copy and is counted.

## 2. Under-block

The look for keys knows the common forms. A password written as an ordinary word is not recognised, as with job programs before.

## 3. Level-of-abstraction fit

Simplest sound route: the receiving machine decides about room and time, because only it knows them. The sender decides only whom it asks.

## Framework generality

The same for every engine: the server makes, sends and keeps the copy.

## 4. Signal and authority

None new for a person. The new route is behind the same sign-in as the restore. Pieces go only to the machine that was asked. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

None. No model is asked.

## 5. Interactions

It stands on the change that keeps a restore from removing the backup it restores: an opened copy is often the oldest. Nightly work of the test line comes first; a busy machine says so.

## 6. External surfaces

One field in GET /backups, one new route, one new command between machines, one paragraph in the guide of the agent. Backups now also hold hooks somebody wrote for the agent.

## 7. Multi-machine posture

This is the change: each machine sends its own snapshot to one other active, paired machine of the same agent, over the signed channel. A machine marked as removed gets nothing. A machine can be set to take no copies and still sends its own; with backups switched off it does neither.

## 8. Rollback cost

Revert the commit. Copies already kept stay as files under backups and can be removed by hand; no other code reads them.

## Conclusion

An agent with two computers has a checked copy of each on the other, as soon as one night found room and time there. Tried with invented agents: a snapshot was packed, sealed, fetched in pieces, checked, opened and restored, and every file was the same. A changed byte was found and the older copies stayed.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One try per look until one machine took the copy, then the next night. A fetch that stops goes on with the next offer. The newest three stay, the rest goes only after a checked copy.

## Evidence pointers

tests/unit/backup-second-copy.test.ts, tests/integration/backup-second-copy-routes.test.ts, tests/integration/backup-snapshot-worker.test.ts, tests/unit/identity-piece2d-fence-lease-routing.test.ts. Tried with invented agents: a snapshot was packed, sealed, fetched in pieces, checked, opened and restored, and every file was the same. A changed byte was found and the older copies stayed.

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

## Second-pass review

**Reviewer:** No Security Stalls, and Identity and Security Levels for the seal and the path. Not the author.

**Verdict:** PASS on the code, read whole by both on 27 December 2026. The proof are the runs named in this record.

1. Every piece is sealed for the machine that was asked, with the function that already carries secrets, and is given only to that machine.
2. A copy counts only after every file was compared. A copy whose archive is gone is fetched again, also when a note says that it is there.
3. Two offers at the same time cannot both start a fetch.
4. Job programs keep the room they had; hooks take what is left. The limit of the look for credentials is named.
5. The snapshot made for the copy is always removed, also when packing fails. Too little room on either side means no copy that night.
6. After the first review came one more setting: a machine that takes no copies and still sends its own. No Security Stalls read these lines too.
