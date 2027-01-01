# Repair daily usage totals one day at a time after restart: side effects

**Change class:** correction — corrects: observed: Opening the metrics database held up requests while the server rebuilt a month of totals. Each restart could also shrink the total for the day exactly 30 days ago as its underlying records expired. — surface: Server startup and the daily usage and quality reports.

Tier 1. Runtime file: src/monitoring/FeatureMetricsLedger.ts. Test file: tests/unit/feature-metrics-spend-rollup.test.ts.

- **Harm removed.** Opening the metrics database held up requests while the server rebuilt a month of totals. Each restart could also shrink the total for the day exactly 30 days ago as its underlying records expired.
- **Smallest change.** Queue the repairs when the database opens. Alternate usage and quality calculations, newest day first, and give requests a turn between transactions.
- **Left out on purpose.** The scheduled cleanup and explicit repair calls still run synchronously. Record retention and the database format stay the same. The boundary assumes the default 30 days of usage records. Shorter retention can leave other days incomplete. Totals already lost cannot be reconstructed from expired records.
- **Over-block and under-block.** The boundary assumes the default 30 days of usage records. Shorter retention can leave other days incomplete. Totals already lost cannot be reconstructed from expired records.
- **Failure.** If the clock fails while a repair is being scheduled or running, the ledger stays open and can record and report usage once the clock works again. If a daily transaction fails, its previous values remain. Recent days are checked again on the next start. An interruption during the first import into an empty per-model table can leave older days missing if that table is no longer empty on restart.
- **Does the server wait?** Daily totals can briefly show their earlier values while the check runs. With the usual 30 days of records, the server keeps the saved total for the day whose records have begun to expire. Earlier losses cannot be recovered from missing records.
- **Layer and authority.** This changes the timing of local calculations only. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The timer belongs to one open ledger. Closing that ledger cancels the timer. The timer alone cannot keep a process running.
- **External surfaces.** Server startup and the daily usage and quality reports.
- **Rollback.** Reverting the change restores synchronous startup repair, including its risk of reducing the oldest daily total. It cannot reconstruct expired entries.
- LIVE: To be looked at after the installation: compare the startup pause and check the stored boundary total across restarts.

## Seen before

In a temporary database with invented records, a stored total of 240 tokens fell to 180, 120 and 40 on three restarts as records expired. The startup repair now leaves that stored day alone.

## Constitution check

The completed run on December 30, 2026 covered 113 standards and raised four questions.

1. The usage repair covers the 30 most recent calendar days. With the default retention, the preceding day has already begun losing records. Replacing its total with a partial sum was observed in the restart test. The server controls raw usage retention separately from the ledger. A shorter setting can still leave partial days inside this window, and a longer setting can leave an additional complete day unchecked. Adapting the repair to changes in retention requires knowing which records have already expired. This change makes no completeness claim for custom settings.
2. The first import of older per-model history begins only when the table is empty at opening. If interrupted after writing some days, the next start repairs the recent window but can miss older days. The source records remain subject to normal expiry. A durable progress record would be needed to distinguish a partially completed import from retained historical totals. This is a known limitation for older databases.
3. Each server opens its own feature-metrics.db in its server data directory. It recalculates local totals from local records in the same database. No machine directs a peer to rebuild totals. Each daily replacement is one database transaction.
4. One timer alternates usage and quality repairs and releases the event loop after each day. Rebuilding just the days since the last start would miss a failed write with an older timestamp. Rechecking the recent window avoids a last-start marker and a separate worker. Closing the database cancels the next step. This covers ordinary restarts within the window, with the first-import limitation above.

## Framework generality

The same ledger handles every feature and model. Each transaction replaces one day using its underlying records.
