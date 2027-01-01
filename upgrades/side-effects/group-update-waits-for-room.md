- **Harm:** An update downloads a second complete copy of the program. Only the first installation asked whether the disk has room for it. On a nearly full disk an update can stop halfway, try again at every look, and take the last room from the agent that is still running.
- **Smallest change:** The check of the first installation moves to a small shared file, with the same number. An update asks it before it creates anything. Too little room is a wait, not a failure: nothing is counted against the version, and the next ordinary look tries again.
- **Left out on purpose:** No new number, no new setting and no new timer. Nothing is deleted to make room; that is the work of the part that looks after the disk. Going back to the version before downloads nothing and is not held.

# Side-Effects Review — Group: an update waits when the disk is too full for it, and the status says why

**Version / slug:** `group-update-waits-for-room`

**Change class:** correction — corrects: observed: old work copies had filled the disk before the outage of November, and nothing looked at the free room before an update; only the first installation of the agent asked for it. — surface: every installation of a newer version of the agent.

## Summary of the change

applySelectedUpdate() reads the free bytes after an interrupted promotion is put back and before the candidate folder exists. Below the shared minimum it returns the refusal low-disk-space. AutoUpdater records it without counting a failure. The peer repair asks before it closes its line.

## Composition

The single member is upgrades/side-effects/update-waits-for-room.md, with its plain record upgrades/side-effects/update-waits-for-room.eli16.md and its release fragment upgrades/next/update-waits-for-room.md.

## Decision-point inventory

None by a model. One comparison of two numbers decides.

## 1. Over-block

An update that would just have fitted can wait if less than the fixed amount is free. The running version goes on, and the status says what is missing.

## 2. Under-block

Other programs can fill the disk while the download runs. Such an update can still fail, as before, and the running version stays.

## 3. Level-of-abstraction fit

Simplest sound route: the one function every installation passes through. The peer repair asks the same question earlier, because it would otherwise pause its line for nothing.

## Framework generality

The update belongs to the agent and not to the AI program behind a session. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## 4. Signal and authority

No new right. It only holds back an installation the agent would have started itself. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made by a model. No model call is added.

## 5. Interactions

The wait for an older copy that is kept on purpose stays in front and is unchanged. The part that looks after the disk goes on giving its own notices; this change sends none.

## 6. External surfaces

No new route, setting or button. Three existing answers of the server name the new reason with status 409, and the existing line in the update status carries the sentence.

## 7. Multi-machine posture

Each computer asks for its own disk only. On a computer that helps with tests, the check comes before its test line is paused, so a full disk does not stop the line again and again for nothing.

## 8. Rollback cost

Revert the commit. Updates no longer ask for room, and the first installation keeps its check.

## Conclusion

An update that does not fit waits, says why, and leaves the running agent its room. Before this change nine cases failed: npm started although one byte was missing, an update that was cut off was not put back before the wait, repeated looks did not stay quiet, the refusal was announced as a broken release, an exact version was counted as failed, the test line was paused and drained for nothing, room lost in between was counted as a failed repair, and two answers of the server did not name the reason. Exactly enough room and a disk that gives no answer passed before and pass now.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each look asks anew and remembers nothing that outlives the shortage. With room, the next look installs. Without room, nothing adds up: no folder, no failed count, no message.

## Evidence pointers

tests/unit/update-disk-space.test.ts (new), tests/unit/line-steward-peer.test.ts, tests/integration/update-apply.test.ts, tests/e2e/update-native-candidate-lifecycle.test.ts. Before this change nine cases failed: npm started although one byte was missing, an update that was cut off was not put back before the wait, repeated looks did not stay quiet, the refusal was announced as a broken release, an exact version was counted as failed, the test line was paused and drained for nothing, room lost in between was counted as a failed repair, and two answers of the server did not name the reason. Exactly enough room and a disk that gives no answer passed before and pass now.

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

## Second-pass review

**Reviewer:** echo-safe-build-updates, a session that did not write the code, on 31 December 2026

**Verdict:** PASS on the code

1. In the first version a computer that helps with tests asked for room only inside the installation. Every try would have paused and emptied its test line for nothing. The reviewer asked for the question before that. It is in, beside the wait for a kept older copy.
2. The first version waited longer than usual after such a try. The ordinary spacing is back, because no attempt was spent.
3. All three answers of the server name the reason with status 409. Before, one of them would have spoken of an error.
4. The free room is read after an interrupted change of versions was put back. That step only renames and must never wait for room.
5. The needed room stays the number of the first installation. The reviewer accepts that.
6. The reviewer read the source and the difference between both versions and ran no suite.
