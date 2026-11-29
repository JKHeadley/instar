# Chief of Staff copying no longer freezes on a newer kind of record

<!-- bump: patch -->

## What Changed

The Chief of Staff record validator stores and ignores a record type it does not know (a bounded lower-case name), instead of rejecting it. The incoming entry is kept on disk as received; readers see only the bare type and ignore it. An unknown type must use keys under its own non-reserved name, and a known record or a delete found under such a key is rejected as malformed, so an unknown record can never displace a known one. A rejected record marked the sending machine's whole Chief of Staff stream as suspect and stopped every later batch at that record, so a single new record type could freeze all Chief of Staff copying from that machine to any machine on an older version, and to every machine after a rollback. Malformed type names are still rejected and known types are checked as before.

## What to Tell Your User

If your agent runs on more than one machine, its Chief of Staff keeps copying between them during updates, even when one machine is a version behind.

## Summary of New Capabilities

- Chief of Staff replication tolerates newer record types from machines on a newer version.

## Evidence

`tests/unit/cos-unknown-record-type.test.ts` (4 tests; two fail on the previous validator) and the updated schema case in `tests/unit/ChiefOfStaffStore.test.ts`. All 11 unit files that touch the Chief of Staff store pass (244 tests), the six integration files that touch it pass (21 tests) and its three e2e files pass (5 tests); tsc is clean.
