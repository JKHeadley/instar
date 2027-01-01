- **Harm:** Opening the metrics database held up requests while the server rebuilt a month of totals. Each restart could also shrink the total for the day exactly 30 days ago as its underlying records expired.
- **Smallest change:** Queue the repairs when the database opens. Alternate usage and quality calculations, newest day first, and give requests a turn between transactions.
- **Left out on purpose:** The scheduled cleanup and explicit repair calls still run synchronously. Record retention and the database format stay the same. The boundary assumes the default 30 days of usage records. Shorter retention can leave other days incomplete. Totals already lost cannot be reconstructed from expired records.

# Side-Effects Review — Group: repair daily usage totals one day at a time after restart

**Version / slug:** `group-daily-metrics-repair`

**Change class:** correction — corrects: observed: Opening the metrics database held up requests while the server rebuilt a month of totals. Each restart could also shrink the total for the day exactly 30 days ago as its underlying records expired. — surface: Server startup and the daily usage and quality reports.

## Summary of the change

After a restart the server checks daily totals one day at a time so it can answer requests between days.

## Composition

The single member is upgrades/side-effects/daily-metrics-repair.md, with its plain record upgrades/side-effects/daily-metrics-repair.eli16.md and its release fragment upgrades/next/daily-metrics-repair.md.

## Decision-point inventory

- Usage repair covers today through 29 days ago. Quality repair still includes day 30. All grades for the selected decisions enter the ranking, even those recorded on other days.
- The timer belongs to one open ledger. Closing that ledger cancels the timer. The timer alone cannot keep a process running.
- The boundary assumes the default 30 days of usage records. Shorter retention can leave other days incomplete. Totals already lost cannot be reconstructed from expired records.

## 1. Over-block

Requests can still wait for one daily transaction.

## 2. Under-block

A write between turns is included once when its day is rebuilt.

## 3. Level-of-abstraction fit

Simplest sound route: The existing database permissions and report readers stay the same.

## Framework generality

The same ledger handles every feature and model. Each transaction replaces one day using its underlying records.

## 4. Signal and authority

This changes the timing of local calculations only. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No new model judgment or permission decision is introduced.

## 5. Interactions

The scheduled cleanup and explicit repair calls still run synchronously. Record retention and the database format stay the same.

## 6. External surfaces

Server startup and the daily usage and quality reports.

## 7. Multi-machine posture

The timer belongs to one open ledger. Closing that ledger cancels the timer. The timer alone cannot keep a process running.

## 8. Rollback cost

Reverting the change restores synchronous startup repair, including its risk of reducing the oldest daily total. It cannot reconstruct expired entries.

## Conclusion

Daily totals can briefly show their earlier values while the check runs. With the usual 30 days of records, the server keeps the saved total for the day whose records have begun to expire. Earlier losses cannot be recovered from missing records. In a temporary database with invented records, a stored total of 240 tokens fell to 180, 120 and 40 on three restarts as records expired. The startup repair now leaves that stored day alone.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. There is no new request for the person to answer.

## Evidence pointers

tests/unit/feature-metrics-spend-rollup.test.ts. In a temporary database with invented records, a stored total of 240 tokens fell to 180, 120 and 40 on three restarts as records expired. The startup repair now leaves that stored day alone.

## Seen before

In a temporary database with invented records, a stored total of 240 tokens fell to 180, 120 and 40 on three restarts as records expired. The startup repair now leaves that stored day alone.

## Constitution check

The completed run on December 30, 2026 covered 113 standards and raised four questions.

1. The usage repair covers the 30 most recent calendar days. With the default retention, the preceding day has already begun losing records. Replacing its total with a partial sum was observed in the restart test. The server controls raw usage retention separately from the ledger. A shorter setting can still leave partial days inside this window, and a longer setting can leave an additional complete day unchecked. Adapting the repair to changes in retention requires knowing which records have already expired. This change makes no completeness claim for custom settings.
2. The first import of older per-model history begins only when the table is empty at opening. If interrupted after writing some days, the next start repairs the recent window but can miss older days. The source records remain subject to normal expiry. A durable progress record would be needed to distinguish a partially completed import from retained historical totals. This is a known limitation for older databases.
3. Each server opens its own feature-metrics.db in its server data directory. It recalculates local totals from local records in the same database. No machine directs a peer to rebuild totals. Each daily replacement is one database transaction.
4. One timer alternates usage and quality repairs and releases the event loop after each day. Rebuilding just the days since the last start would miss a failed write with an older timestamp. Rechecking the recent window avoids a last-start marker and a separate worker. Closing the database cancels the next step. This covers ordinary restarts within the window, with the first-import limitation above.

## Second-pass review

**Reviewer:** Token Pacing

**Verdict:** Code review passed on December 30, 2026 for fb28abd5 on aeb3a870. The reviewer reread the full startup function after the clock failure in the second revision and checked the third revision against the bundle. The reviewer did not run the candidate tests.

The first review reproduced a shrinking daily total using invented entries. The revision keeps the stored total for the partially expired day. It also checks whether the per-model table is empty before yielding for the first time. This lets an older day enter the initial import even when a new decision receives a grade immediately after opening. The test suite covers both corrections. Interrupting that initial import can still leave older per-model history incomplete.
