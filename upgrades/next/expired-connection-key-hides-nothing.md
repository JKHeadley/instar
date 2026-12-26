# An expired connection key is called expired and hides nothing

## What Changed

GET /mesh/rope-health: keyExpiry.soonest is now always the next key that will expire, never one in the past. A new optional field keyExpiry.expired holds a key that has expired: the own one of this machine, or one of another machine whose key expired within the warning time. The digest has a sentence for each. The setting keyExpiryWarnDays now also says how long an expired key of another machine is named.

## What to Tell Your User

The daily note about the connections between the machines of your agent says "expired" when a key has expired, and no longer repeats a machine that has been gone for months.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, outside the test runner, with made-up dates: with a key gone for 87 days and one that expires in a week, the old digest said "expires in 0 days" and did not name the second one. The new one names only the second one. Six new cases and three edited ones. Seven are planned to fail without the change: a machine gone for 87 days is not reported every day; it does not hide the one whose key expires next week; a key of the last days is called expired, beside the next one; the own expired key stays, however old; two about reading the dates; and an older case about a foreign device. The three edited cases expected a key that had expired 16 days before to be the next one. In one of them the date was moved to six days before, because that case is about a real expiry still being reported.
