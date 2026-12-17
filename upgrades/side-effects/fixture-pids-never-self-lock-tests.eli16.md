# More test process numbers that can never be the test's own (plain-English overview)

**Change class:** correction — corrects: observed: a read of 15 test files (2026-12-16) found five whose fixed fixture process ids reach a "that is my own process" check (ResumeQueue lock liveness, SingleInstanceLock release and the dead-holder test seam, browser enrollment target check); if the OS hands the test worker that same id, the test outcome changes — surface: fixture process ids in five unit test files plus one shared test helper

Some code checks "is this process me?". Five test files gave that code made-up process numbers. If the computer happened to give the test itself one of those numbers, the test would act differently and could fail for no real reason. Now those numbers go through a small helper that changes any number that would match the test itself.

## Seen before

- **Searched:** fixed process numbers in tests whose code compares with the test's own process number.
- **Found:** (searched 2026-12-16) the same problem fixed in the semaphore tests today; five more files exposed, ten not.
- **Differs:** a shared helper for these five files.
