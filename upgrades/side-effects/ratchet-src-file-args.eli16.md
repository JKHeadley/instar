# Whole-src ratchet: a src file passed as separate join arguments is a file read, not a walk (plain-English overview)

**Change class:** correction — corrects: observed: pull request 4704 failed its full run (14 Dec) because the whole-src ratchet counted a test that lists only its own temp folders and reads one src file, passed as separate join arguments, as a walk of src — surface: tests/unit/whole-src-scan-tests-ratchet.test.ts only (the ratchet's text heuristic and its own cases)

Some tests look at every file in the source folder. Focused test runs cannot find them by following imports, so they are kept on a list, and a check makes sure every such test is on it. The check guesses from the test's text: a folder listing plus the source folder's name means "this test scans the source".

The guess was wrong for a test that lists only its own temporary folders and reads one source file by naming the folder and the file as separate pieces. Tonight that made a good change fail. Now a source path that ends in a file name counts as reading one file. A test that really lists the source folder still counts.

## Seen before

- **Searched:** the ratchet's history (it started from the pipeErrorGuard miss, 7 Dec) and its existing cases, which already exclude a quoted single-file path under src.
- **Found:** 2026-12-14, pull request 4704 failed on server-commands.test.ts for this pattern; 7 files already on the list (for example host-semaphore-core and upgrade-guide-check) match only this pattern, so the same false positive was paid for by listing them.
- **Differs:** the earlier exclusion covered one quoted path ('src/core/x.ts'); this one covers the same file read written as separate join arguments, and keeps a folder written that way counted.
