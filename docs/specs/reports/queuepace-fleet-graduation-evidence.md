# Queue pace fleet rung: graduation evidence against the spec criterion

Read 2026-12-18 between 11:40 and 11:50 PST on the development agent (Echo, Studio), read-only:
`.instar/logs/queue-pace.jsonl`, the evolution store (`state/evolution/action-queue.json`,
`action-archive.json`), and the feedback drain database (opened `mode=ro`). Window: the 14 days to
2026-12-18 19:40 UTC. No test, lint or build was run.

The criterion is the one in `docs/specs/queue-pace.md` (rollout, "graduation criterion"), used
unchanged: for 14 consecutive days on the dev agent, at least 95% of hourly rows per queue are `ok`,
zero `count-drift` rows remain unexplained, and every dry-run would-tick had fresh `worker` evidence
and no gate it would have breached.

## 1. Per-queue ok share (bar: at least 95% for each queue)

| queue | interval rows | ok | share | count-drift rows | days with rows |
|---|---|---|---|---|---|
| commitments | 336 | 336 | 100% | 0 | 15 |
| evolution | 336 | 329 | 97.9% | 7 | 15 |
| feedback.fix | 336 | 336 | 100% | 0 | 15 |
| feedback.triage | 336 | 327 | 97.3% | 9 | 15 |
| maturation.fix (stepped per review) | 6 | 6 | 100% | 0 | 6 |

Holds for every queue.

## 2. Count-drift rows (bar: none unexplained)

There are 16 rows. Each was traced to the specific items that caused it. Both causes are on the
measurement side: the item counts in the owner stores are right, and the ledger's event stream
misses one transition the owner does not timestamp. No work item was lost or double-counted in the
owner store.

### Class A: evolution, 7 rows (12 items). An action is created and archived inside one read window.

The evolution adapter emits `entered` only from live actions (`listActions`), but it emits the
archive exit (`archivedAt`) from the archive. An action that is created and archived (cancelled, or
completed and archived) between two hourly reads therefore gets an exit event for an id that was
never in the open set, and reconciliation counts one mismatch for it.

| row (slot end, UTC) | drift | read window (UTC) | items created and archived inside it |
|---|---|---|---|
| 12-04 23:00 | 4 | 22:03:54 to 23:02:59 | ACT-2262, ACT-2264, ACT-2265, ACT-2266 (created 22:30:48, cancelled and archived 22:30:58 to 22:31:05) |
| 12-05 14:00 | 1 | 13:00:24 to 14:00:26 | ACT-2346 (13:31:13, archived 13:31:18) |
| 12-06 10:00 | 1 | 09:03:42 to 10:03:46 | ACT-2448 (09:03:58, archived 09:04:03) |
| 12-08 00:00 | 1 | 12-07 23:01:52 to 00:01:56 | ACT-2655 (23:34:28, archived 23:34:59) |
| 12-09 06:00 | 1 | 05:01:29 to 06:03:09 | ACT-2740 (05:45:34, completed and archived 05:53:38) |
| 12-09 08:00 | 1 | 07:03:10 to 08:03:22 | ACT-2742 (07:17:51, archived 07:41:55) |
| 12-16 06:00 | 3 | 05:01:12 to 06:00:19 | ACT-2749, ACT-2750, ACT-2751 (created 05:31 to 05:45, completed and archived 05:44 to 05:53) |

Every row's drift equals the count of such items. ACT-2560 (12-07 08:06:57, archived 08:07:08) is
the same case, but that hour stayed inside the 10% tolerance and wrote an `ok` row.

### Class B: feedback.triage, 9 rows. A second `hold` decision on an item whose hold-to-queued return has no timestamp.

The triage adapter counts each `triage_decisions` row as a completion. An item that is held, then
returned to the queue, then held again inside one window, gets two completions. The return in between
is stamped in `last_requeued_at` only for the latest return (an earlier stamp is overwritten, and some
returns are not stamped at all). So the second decision finds the item not open, and reconciliation
counts one mismatch. The spec already names this transition as having no timestamp of its own
("the triage hold→work return").

| row (slot end, UTC) | drift | decision sequence range | item with two hold decisions |
|---|---|---|---|
| 12-05 01:00 | 1 | 832 to 836 | feedback-773454cf (835, 836) |
| 12-05 15:00 | 1 | 852 to 855 | feedback-528c6da8 (854, 855) |
| 12-06 13:00 | 1 | 878 to 880 | feedback-38b325f6 (879, 880; no requeue stamp at all) |
| 12-06 16:00 | 1 | 884 to 887 | feedback-6c2c909d (886, 887) |
| 12-06 21:00 | 1 | 887 to 893 | feedback-c88435a5 (888, 893) |
| 12-07 00:00 | 1 | 896 to 897 | feedback-107a01f4 (895 in the window before, at 23:04:12, then 897 at 23:15:40; the only requeue stamp, 23:03:54, is before both) |
| 12-07 01:00 | 1 | 897 to 899 | feedback-9d891495 (898, 899) |
| 12-07 05:00 | 1 | 900 to 903 | feedback-bb9d89cf (901, 902) |
| 12-07 16:00 | 1 | 903 to 905 | feedback-6c2c909d (904, 905) |

Holds: all 16 rows are explained, item by item, with no change to the criterion.

### What this means for the fleet

Class A also happens on fleet agents (any agent whose evolution actions are created and closed
within an hour). Class B happens only where the feedback drain runs. Both stay visible as
`count-drift` rows, which is the ladder's rollback signal (ceiling 5% of rows). Fixing the two
adapters (emit `entered` from the archive's `action.createdAt`; treat a repeated decision on a held
item as an implied return) is a separate measurement fix, outside this rung change. It is not a
change to the criterion.

## 3. Pace tuner dry-run would-ticks

The tuner was never turned on for Echo (`queuePace.tuner.enabled` unset, default false), so there is
no `logs/queue-pace-tuner.jsonl` and no would-tick. The clause holds, but only because nothing
happened (zero would-ticks, zero breaches), and nothing in it is evidence for the tuner. The fleet
rung does not change the tuner, which stays off and in dry-run.

## 4. Consecutive days

Rows cover 15 days with no gap day for the four hourly queues. With section 2's explanations, the
spec criterion holds for the 14 days to 2026-12-18 19:40 UTC.

## 5. Second reading after the adapter fix (2026-12-19)

Sections 1 to 4 are the first reading and are kept as written. The adapter fix (CMT-5196, PR #4759)
merged on 2026-12-18 at 21:34 PST.

**Live hours.** Ten hourly rows per queue were written between the merge (05:34 UTC) and 2026-12-19 15:00 UTC.
A version containing the fix (1.3.2244) was read as current here at 08:06 UTC, so the last seven ran
the fixed code; the record does not show which version wrote the first three. None drifted, but evolution had one active hour and feedback.triage none. Feedback.triage has had no
transition since 2026-12-07, so waiting longer would not have produced evidence soon.

**Replay.** The recorded hours from 2026-12-05 14:00 to 2026-12-19 15:00 UTC (337 per queue) were
rebuilt from the owner stores, opened read-only, and run through the installed code (version
1.3.2258): the real `evolutionAdapter`, `feedbackTriageAdapter` and `reconcileInterval`.

| check | evolution | feedback.triage |
|---|---|---|
| hours replayed | 337 | 337 |
| rebuilt open set matches the id digest recorded at the time | 337 (rebuilt from timestamps) | 337 (see limits) |
| active hours | 66 | 24 |
| control: old logic gives the recorded ok or drift result | 66 of 66 | 24 of 24 |
| control: old logic gives the recorded counts on active ok hours | 61 of 61 | 16 of 16 |
| drift as recorded | 5 | 8 |
| **drift with the fixed code, active hours** | **0** | **0** |
| drift with the fixed code, all 337 hours | 0 | 0 |
| hours marked `turnover: 'incomplete'` by the fixed code | 0 | 8 |
| completions, old logic, then fixed | 0, then 5 | 43, then 53 |

The other 3 of the 16 drift rows in section 2 fall before the first replayed hour.

**Limits.**

- The digest check is independent evidence for evolution only. For feedback.triage the open set is empty
  in almost every hour, and the few others were found by searching for the ids that give the recorded
  digest, so a match is true by construction. The evidence there is that no hour was unrecoverable.
- The replay tests the known causes on past data. It does not show how new kinds of activity behave.
- For feedback.triage, the fixed code counts a decision on an item that was not open as an implied
  return. That cause can therefore no longer appear as drift. It appears as incomplete turnover, and
  the tuner never counts those hours (CMT-5197, PR #4778).
- On two of the eight triage drift hours (12-05 15:00 and 12-06 16:00) the control finds a drift of 2
  where 1 was recorded. The likely reason is that a later return overwrote the return time stamp
  that was present when the hour was first read. The ok or drift result is the same.
