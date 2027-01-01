# The health list shows when server memory stays high

## What Changed

The health list gains a single internal entry for a sustained rise. The entry includes JavaScript heap growth when heap use rose between readings.

## What to Tell Your User

If resource sampling is on, your agent can see when high server memory use began. You need do nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change, five planned cases fail. Sustained high readings leave no entry, including on a smaller computer using the one-third limit. After restart there is no original entry to close. After newer events fill the list there is no saved resolution to read. In the last case, the old version leaves no stored finding to read. The cases cover equality at both limits, a gap between high readings, continued high use, the first high timestamp and heap growth. A connected feedback receiver counts submissions. A fresh reporter reads the saved entry and the case checks its original timestamp and resolution.
