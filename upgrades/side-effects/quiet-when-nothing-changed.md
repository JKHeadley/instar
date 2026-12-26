# Notices about the disk and a lost connection only when something changes: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, in the code and in the alerts topic, a session that lost its connection for two minutes sent one notice for the loss and one for the return, and with the daily digest switched off the note that a disk notice was held quiet went out on every day with any disk notice, also when each one had been delivered — surface: the alerts topic and the disk notices

Tier 1. Runtime file: src/monitoring/DiskSteward.ts, src/monitoring/DiskStewardPoster.ts, src/messaging/NotificationSelectivityGate.ts, src/monitoring/SocketDisconnectSentinel.ts, src/monitoring/SentinelNotifier.ts, src/commands/server.ts. Test file: tests/unit/diskSteward.test.ts, tests/unit/diskStewardPoster.test.ts, tests/unit/notification-disk-push-default.test.ts, tests/unit/monitoring/SocketDisconnectSentinel.test.ts.

- **Harm removed.** Three kinds of notices told the owner nothing he could use. A session that lost its connection for two minutes wrote twice: lost, and back again. A disk that stayed equally full wrote again every few hours, and once more when it was fine again. And with the daily digest switched off, a note about a disk notice "held quiet" came on every day with a disk notice, even if every one of them had arrived.
- **Smallest change.** The places that write are asked one question more: has something changed for the reader? The cleaning of the disk, the attempts to reconnect and all limits stay as they are.
- **Left out on purpose.** The first disk warning, a rise of the level at once, the warning when a connection cannot be restored, every retry until a warning is delivered, how often the disk is cleaned, the size of all thresholds, and the daily digest when it is switched on.
- **Over-block and under-block.** Somebody who liked to read "fine again" does not get it any more. The state can be seen on the page of the machine at any time.
- **Failure.** If the time of the last notice is missing, for example in an older file, the program speaks. In doubt a notice comes once more instead of not at all.
- **Does the server wait?** No. Notices only become fewer.
- **Layer and authority.** No permission changes. The program decides less often to write, never more often. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine watches its own disk and its own sessions. The machine with the lead sends the disk notices of the others as before; an older machine that still sends "fine again" is understood.
- **External surfaces.** Notices in the alerts topic and the disk topic, and one daily note. No page, route or setting changes.
- **Rollback.** Revert the commit. The notices come as often as before; an older version ignores the one additional number in the saved state.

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

## Framework generality

No difference: both watchers look at sessions of claude-code and codex-cli alike and use no model.
