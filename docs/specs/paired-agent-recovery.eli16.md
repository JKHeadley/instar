# Keep Damaged Pairing Records From Becoming Empty Permissions

When an agent cannot read its pairing records, treating that as an empty list can make a later save destroy existing permissions and restrictions. This correction keeps uncertainty explicit. It preserves the file or dangling link, refuses to use unknown authority and explains that authentic records and current permissions must be checked before an explicit reload. It does not recreate connections from old chat names or clear a backup for restoration.

The protection also covers damage that appears after startup but before a scheduled save. The manager checks the backing file before exposing authority and before replacing it. A changed file is held for explicit reload rather than silently adopted or overwritten. Ordinary inbound messages receive an explicit refusal while the store is unavailable. This uses the existing single-writer contract; it is not a new lock or a guarantee against another writer racing between a check and replacement.

Credential checks use the peer's current record and a valid identity key bound to its fingerprint, rather than an old object retained before repair. A removed, downgraded, changed-key or paused peer cannot keep credential authority through that object. Older records can still be read, but missing identity proof does not grant eligibility. Existing encrypted-channel and owner-approval rules still apply.

An actual empty result offers the existing invitation process. A fleet result offers that guidance only when the queried machines returned complete, fresh, empty answers. An unavailable or stale machine cannot be counted as proof that its pairings disappeared.

Two other older defects remain assigned to a separate security change: a stored display field masking a Finish pause, and an inbound operation list omitting explicit blocks. Their ownership and evidence are recorded; this correction does not claim they are fixed. Identity must approve the final security tree, and normal hooks and full shared verification remain required. The work does not establish why historical pairings vanished, restore erased pairings, or solve the separate phone-approval journey.
