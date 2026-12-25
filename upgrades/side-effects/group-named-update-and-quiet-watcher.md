# Side-Effects Review — Group: one named release can be installed, and the connection watcher no longer blocks

**Version / slug:** `group-named-update-and-quiet-watcher`

**Change class:** correction — corrects: observed: on 24 December 2026 from 15:50 to 16:23 PT one machine could not take the published release 1.3.2471, because npm's pointer to the newest stood on 1.3.2468 and the update request took no number; it was updated with a hand-written script — surface: the update request installs the release it is asked for

1. **Harm, one per member:** (1) On 24 December 2026 from 15:50 to 16:23 Pacific one machine could not take the published release 1.3.2471, because npm's pointer to the newest stood on 1.3.2468 and the update request took no number. It was updated with a script written by hand. (2) On the same day, 18:05 to 18:10 Pacific, the server of one machine read session screens 1,450 times in five minutes with a call that blocks, together 8.5 seconds of standing still. About 800 of them fit the watcher for lost connections; that part is an estimate from its round and the number of sessions.
2. **Smallest change:** the ordinary update request takes one optional release number and passes it to the installer that already exists for exact releases; and the server hands the watcher the read that does not block, which the two watchers beside it already use.
3. **Left out:** a new route, a setting, a second installer, a way around the holds and a call to another machine; other intervals, a shared memory of screens, and the rare check after a repair attempt. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Same installer, same holds; taken only from the machine itself | group-named-update-and-quiet-watcher.md | upgrades/side-effects/named-update-and-quiet-watcher.eli16.md |
| What counts as a lost connection does not change | group-named-update-and-quiet-watcher.md | upgrades/side-effects/named-update-and-quiet-watcher.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both are small, and both touch a file of the server that needs the full screen. One screen serves them, and each can be undone alone.
- **What is run:** the own tests of the members, the newer tests that name their files, and the tests that read whole source folders, on this head and joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none. The update request reads no session, and the watcher installs nothing.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** a development build is refused by the update request; it has a request of its own. The watcher uses the same patterns over the same forty lines.
2. **Under-block:** an older release can be named; the updater's own rules for older versions apply. A screen that cannot be read is read again in the next round.
3. **Level of abstraction:** one field on an existing request, and one existing read handed to an existing watcher.
4. **Signal vs authority:** no gate gains or loses authority. See docs/signal-vs-authority.md. A named release is taken only from the machine itself.
5. **Interactions:** a waiting restart for another version is dropped by the updater, as with the existing exact request. Two readers of the same screen share one tmux start, as before.
6. **External surfaces:** one optional field. A request without it runs as before.
7. **Multi-machine posture:** machine-local by design: each machine installs its own copy and watches its own sessions. A machine of the test line keeps its own request and stays on the version it is compared with.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

The watcher looks for the same text in sessions of claude-code, codex-cli and gemini-cli; only the way of reading changed. The update request knows no sessions.

## Self-action

unbounded-self-action: no controller, timer, retry or job is added. The watcher keeps its round and starts no second pass on top of a running one; one request makes at most one install.

## Tests

- Named release: without the change exactly the 3 planned cases of 9 fail; with it, joined with main, 703 of 703 cases in 20 test files pass.
- Watcher: without the change exactly the 3 new cases of 63 fail; with it, joined with main, 750 of 750 cases pass, and 91 of 91 of the additional files.

## 6b. Operator-surface quality

No screen, button or text changes.

## 6c. Delight the user

If a certain version is needed on one computer, the agent can install exactly that one itself. With many open sessions it answers a little more evenly.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** docs/specs/test-machine-version-self-heal.md made the exact request for the test line and kept it to the machine itself; the watchers for silence and for a stuck transcript were moved to the read that does not block earlier.
- **Differs:** a machine outside the test line had no such request, and this watcher was left behind.

## Constitution check

Checked once for each change on 24 December 2026, every run completed. Named release: three possible points, all answered; only plain release numbers are taken, each machine installs its own copy, and both limits come from an approved spec. Watcher: one possible point, one round at a time; the existing read ends after nine seconds at the latest, so every round goes on and ends.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A machine can be updated to one named release

Tier 1. Files: src/server/routes.ts, src/localVerify/lineSteward/lineStewardRoutes.ts, src/data/awareness/update-to-a-named-release.md, tests/integration/update-apply.test.ts, upgrades/next/update-to-a-named-release.md (release note).

- **Harm removed.** The way above: 33 minutes and a script by hand for one machine.
- **Smallest change.** The updater can already install one exact release (`applyExactVersion`). Only machines that take part in the test line had a request for it. The ordinary update request passes the number on.
- **Left out on purpose.** No new route, no setting, no second installer, no way to skip the holds together with a number, no call to another machine.

### Review

- **Over-block.** A development build is refused here; it has its own request.
- **Under-block.** An older release can be named. The updater's own rules for older versions apply: it sets newer state aside, or refuses.
- **Test machines.** A machine whose server has the test line's part answers 409 and names its own request. So no test machine leaves the version of the leading machine by this way.
- **Who may call.** The same access as any update, and in addition only from the machine itself: not through the tunnel, not from the same-network listener. The check is the one the test line's request already had; it moved into a function that both use.
- **Failure.** The updater's answer goes back unchanged: busy or held 409, failed 500.
- **Layer and authority.** See docs/signal-vs-authority.md. No gate gains or loses authority.
- **Interactions.** A waiting restart for another version is dropped by the updater, as with the existing request.
- **External surfaces.** One optional field. A request without it runs as before.
- **Multi-machine posture.** Machine-local by design: each machine installs its own copy.
- **Migration.** None. The text for agents reaches existing agents with the update.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the update routes, the updater and the specs that name them.
- **Found:** docs/specs/test-machine-version-self-heal.md made the exact request for the test line and kept it to the machine itself.
- **Differs:** a machine outside the test line has no such request.

### Constitution check

Run once on the text before this section; 112 standards, three findings.

- **Judgment Within Floors** (only plain release numbers): kept. Every release has three numbers, and the updater refuses anything else on this road anyway. A development build has its own request, which also checks the build's fingerprint.
- **An Instar Agent Is Always a Multi-Machine Entity** (each machine for itself): the installed copy is a folder on one machine's disk, so it cannot be shared. Which versions the machines run is already shown together elsewhere.
- **Rule 103: Boundaries Come From Governance** (from the machine itself only, and 409 on a test machine): both limits are taken over, not invented here. The approved spec docs/specs/test-machine-version-self-heal.md sets them for the same act (B3 and A5). Without the second one, a test machine could leave the version it is compared on.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The watcher for lost connections no longer blocks the server

Tier 1. Files: src/monitoring/SocketDisconnectSentinel.ts, src/monitoring/sentinelWiring.ts, src/commands/server.ts, tests/unit/monitoring/SocketDisconnectSentinel.test.ts, tests/unit/monitoring/sentinelWiring.test.ts, upgrades/next/socket-watcher-reads-without-blocking.md (release note).

- **Harm removed.** About 800 of the 1,450 blocking reads above, estimated from the watcher's round of fifteen seconds and about 40 sessions. Starting a program without waiting still costs a part: about 2.4 ms instead of 5.8 ms on that machine.
- **Smallest change.** The server hands the watcher the non-blocking read that exists. The round awaits one session after the other.
- **Left out on purpose.** The check after a repair attempt stays as it is, because it is rare. No new interval, no shared memory of screens.

### Review

- **Over-block and under-block.** The same patterns over the same forty lines.
- **A screen that cannot be read.** Nothing is reported, and the next round reads again. Before, a missing screen counted as empty, with the same result.
- **Slow tmux.** A round that still reads when the next one is due makes the next one wait. The existing read ends by itself after its time limit.
- **Stop.** A late answer after the watcher was stopped starts nothing.
- **Layer and authority.** See docs/signal-vs-authority.md. No gate gains or loses authority.
- **Interactions.** Two readers of the same screen with the same depth share one tmux start, as the existing read already does.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: each server watches the sessions of its own machine.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the three watchers built in the same place of the server, and their release notes.
- **Found:** the watchers for silence and for a stuck transcript were moved to the non-blocking read earlier.
- **Differs:** this one was left on the blocking read.

### Constitution check

One run on the final text, 112 standards, one finding.

- **Rule 64 (one round at a time could leave later sessions unseen when a read stalls).** The existing read ends the tmux call after nine seconds at the latest and then answers "not readable", so every round goes on to the next session and ends. Before, a stalled read held up the whole server. The watcher for stuck transcripts works in the same way.

### Framework generality

The watcher looks for the same lost-connection text in sessions of claude-code, codex-cli and gemini-cli as before; only the way of reading changed.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
