# An update waits when the disk is too full for it, and the status says why: side effects

**Change class:** correction — corrects: observed: old work copies had filled the disk before the outage of November, and nothing looked at the free room before an update; only the first installation of the agent asked for it. — surface: every installation of a newer version of the agent.

Tier 1. Runtime file: src/core/installDiskSpace.ts (new), src/core/UpdateChecker.ts, src/core/AutoUpdater.ts, src/commands/install.ts, src/commands/server.ts, src/localVerify/lineSteward/PeerSteward.ts, src/localVerify/lineSteward/lineStewardRoutes.ts, src/localVerify/lineSteward/wiring.ts, src/server/routes.ts. Test file: tests/unit/update-disk-space.test.ts (new), tests/unit/line-steward-peer.test.ts, tests/integration/update-apply.test.ts, tests/e2e/update-native-candidate-lifecycle.test.ts.

- **Harm removed.** An update downloads a second complete copy of the program. Only the first installation asked whether the disk has room for it. On a nearly full disk an update can stop halfway, try again at every look, and take the last room from the agent that is still running.
- **Smallest change.** The check of the first installation moves to a small shared file, with the same number. An update asks it before it creates anything. Too little room is a wait, not a failure: nothing is counted against the version, and the next ordinary look tries again.
- **Left out on purpose.** No new number, no new setting and no new timer. Nothing is deleted to make room; that is the work of the part that looks after the disk. Going back to the version before downloads nothing and is not held.
- **Over-block and under-block.** Over-block: none known. Exactly the needed room is enough. Under-block: the number covers the download and not everything the new version may write later.
- **Failure.** If the free room cannot be read, the update goes on as before this change.
- **Does the server wait?** One question to the disk before each installation. It costs no noticeable time.
- **Layer and authority.** No new right. It only holds back an installation the agent would have started itself. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer asks for its own disk only. On a computer that helps with tests, the check comes before its test line is paused, so a full disk does not stop the line again and again for nothing.
- **External surfaces.** No new route, setting or button. Three existing answers of the server name the new reason with status 409, and the existing line in the update status carries the sentence.
- **Rollback.** Revert the commit. Updates no longer ask for room, and the first installation keeps its check.
- LIVE: on for every agent; nothing to set.

## Seen before

- **Searched:** every way that installs a version, the free-space check of the first installation, the other reasons for which an update waits, and earlier changes about failed updates.
- **Found:** one check, used by the first installation only. A planned wait already existed for the case that the older copy is kept on purpose.
- **Reused:** that check and its number, the existing way to wait, and the existing line in the status.
- **Not a repeat:** an earlier change gave slow connections more time. None asked for room.
- **Honest limit:** the number is the one of the first installation. One installed program takes 750 MB today, measured on three Macs, so the number is twice that. The highest need in the middle of an installation was not measured; the number is a minimum and no promise.

## Constitution check

One completed run on 31 December 2026 at 18:59 Pacific, 113 standards, 3 possible points. One changed the text, two are kept:

- **The minimum may hold back an update that would have fitted (Judgment Within Floors; Structure Decides Alone Only on an Exact Match):** kept. The number was measured on three Macs on the same day: one installed program takes 750 MB. An update lays a second one beside it, so 1.5 GB is the new program and the same again as room in which the running agent can go on writing. Below 750 MB no update can fit. Between both numbers one may fit, and waiting is chosen on purpose: on 27 November one of our Macs ran out of disk space and did no work until the morning. That shortage did not come from an update. Nothing is refused for good: every ordinary look asks again and installs with the first room, no person is asked, and the way back to the older version is never held.
- **The same point, what was not measured:** changed. The paper now says that the highest need in the middle of an installation was not measured, and that the number is a minimum and no promise.
- **A disk that gives no answer lets the update go on (Verify the State, Not Its Symbol):** kept. That is how every update goes today. Refusing would end updates for good on a disk that never answers, and nobody would learn why.

## Framework generality

The update belongs to the agent and not to the AI program behind a session. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.
