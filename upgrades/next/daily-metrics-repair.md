# Repair daily usage totals one day at a time after restart

## What Changed

Queue the repairs when the database opens. Alternate usage and quality calculations, newest day first, and give requests a turn between transactions. Usage repair covers today through 29 days ago. Quality repair still includes day 30. All grades for the selected decisions enter the ranking, even those recorded on other days.

## What to Tell Your User

After a restart the server checks daily totals one day at a time so it can answer requests between days.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In a temporary database with invented records, a stored total of 240 tokens fell to 180, 120 and 40 on three restarts as records expired. The startup repair now leaves that stored day alone. Four cases check a write between days, a decision with grades outside its day, initial per-model history when a new grade arrives before the first timer, and closing between steps. The usage comparison covers the remaining complete days and checks the boundary separately.
