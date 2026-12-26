- **Harm:** three kinds of notices told the owner nothing he could use. A session that lost its connection for two minutes wrote twice: lost, and back again. A disk that stayed equally full wrote again every few hours, and once more when it was fine again. And with the daily digest switched off, a note about a disk notice "held quiet" came on every day with a disk notice, even if every one of them had arrived.
- **Smallest change:** the places that write are asked one question more: has something changed for the reader? The cleaning of the disk, the attempts to reconnect and all limits stay as they are.
- **Left out on purpose:** the first disk warning, a rise of the level at once, the warning when a connection cannot be restored, every retry until a warning is delivered, how often the disk is cleaned, the size of all thresholds, and the daily digest when it is switched on.

# Side-Effects Review — Group: notices about the disk and a lost connection only when something changes

**Version / slug:** `group-quiet-when-nothing-changed`

**Change class:** correction — corrects: observed: on 26 December 2026, in the code and in the alerts topic, a session that lost its connection for two minutes sent one notice for the loss and one for the return, and with the daily digest switched off the note that a disk notice was held quiet went out on every day with any disk notice, also when each one had been delivered — surface: the alerts topic and the disk notices

## Summary of the change

queueAlert compares with the last delivered post: younger than 24 hours, level and critical not higher, free space not lower by two percent of the disk means a silent round, which keeps episode and rhythm. An ended episode drops an unsent alert and posts nothing. SocketDisconnectSentinel emits notice-log for loss and return; server.ts writes it to the log of the watcher. tickDigest sends one fixed sentence if the digest is off, a disk notice exists and the category does not push.

## Composition

The single member is upgrades/side-effects/quiet-when-nothing-changed.md, with its plain record upgrades/side-effects/quiet-when-nothing-changed.eli16.md and its release fragment upgrades/next/quiet-when-nothing-changed.md.

## Decision-point inventory

Every silent branch needs a delivered post to compare with. A post that was only stored does not count as delivered.

## 1. Over-block

A clearly worse state speaks with the next round, not in the same minute: at most two hours later at the critical line, six at the second level and twenty-four at the first. A rise of the level speaks at once. The rounds are the same as before.

## 2. Under-block

A disk that swings by more than two percent can still write more than once a day.

## 3. Level-of-abstraction fit

Simplest sound route: the one place where a disk round becomes a post, and the one place where the watcher of connections speaks. The senders and the store are too late for it.

## Framework generality

No difference: both watchers look at sessions of claude-code and codex-cli alike and use no model.

## 4. Signal and authority

No permission changes. The program decides less often to write, never more often. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment by a model. Times, levels and free space are compared.

## 5. Interactions

The sentence that a session could not be reconnected uses the same way as before. The daily digest, when it is switched on, is untouched.

## 6. External surfaces

Notices in the alerts topic and the disk topic, and one daily note. No page, route or setting changes.

## 7. Multi-machine posture

Each machine watches its own disk and its own sessions. The machine with the lead sends the disk notices of the others as before; an older machine that still sends "fine again" is understood.

## 8. Rollback cost

Revert the commit. The notices come as often as before; an older version ignores the one additional number in the saved state.

## Conclusion

A notice means that something is new. The work behind it goes on as before. On 26 December 2026 two sessions lost their connection and were back two minutes later: two notices, nothing to do. The note about a held disk notice was measured in the counter-proof: it was sent although nothing had been held.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A warning is sent again, with pauses that grow from 15 minutes to six hours, until it is delivered or the disk is fine. A lost connection ends in the log as restored, or with the notice that it could not be restored.

## Evidence pointers

tests/unit/diskSteward.test.ts, tests/unit/diskStewardPoster.test.ts, tests/unit/notification-disk-push-default.test.ts, tests/unit/monitoring/SocketDisconnectSentinel.test.ts. On 26 December 2026 two sessions lost their connection and were back two minutes later: two notices, nothing to do. The note about a held disk notice was measured in the counter-proof: it was sent although nothing had been held.

## Seen before

- **Searched:** the two watchers, the place that sends disk notices, the store of quiet notices, their tests and open changes.
- **Found:** the cleaning of the disk hangs on the same rounds as the notices. So the rounds stay and only the speaking is decided anew.
- **Not a repeat:** no open or landed change decides this.

## Constitution check

One completed run on 26 December 2026: 113 rules were checked. The result is four possible points and no certain fault, all answered here:

- **Judgment Within Floors.** A day and two percent of the disk are fixed numbers. Both were there before: the two percent already ended a waiting time, the day is the former rhythm of the first level. They do not decide about danger: a rise of the level, which follows the free space and how fast it goes, speaks at once, whatever the numbers say. No model is asked on purpose, because this watcher must also work when the disk is nearly full.
- **Near-Silent Notifications.** A disk that stays full is reported once a day. That is wanted: somebody has to free space, and a single notice is easily lost. The note with the digest off comes only on a day with a disk notice and only if disk notices are switched off; it says what to look at.
- **No Unbounded Loops.** An undelivered warning is tried again until it is delivered or the disk is fine. This was so before and is not changed. The pauses grow from 15 minutes to six hours and stay there, one warning at a time, so a sender that is down for long gets four tries a day.
- **Capacity Safety, No Unbounded Self-Action.** The same tries are meant. They start no model, no session and no cleaning, and never pile up: a newer warning replaces the older one, and an unsent one is dropped when the disk is fine.

What this record does not prove: how many notices fewer arrive in a week. After the installation the next disk notice is read, and in the log one round of cleaning on a day without a notice.

## Second-pass review

**Reviewer:** No Security Stalls, a separate session that did not write the code. The words were read by One Decision Card.

**Verdict:** PASS on the code, on 26 December 2026, by reading the whole change beside the former files. The proof is the runs named in this record, not this reading.

1. The rounds that clean the disk and the notices were separated: a silent round keeps the time of the last cleaning, so cleaning runs as often as before.
2. A notice counts as delivered only when the sender says so. A held or failed one is tried again after its waiting time.
3. The reader found three faults on the way, all repaired with a case each: a stale warning after a silent round, a sentence that named a switched-off setting although it was on, and a lost comparison of free space after an episode ended.
4. If a connection cannot be restored, the warning goes out exactly as before.
5. The daily note is saved before it is sent, so a restart does not repeat it.
