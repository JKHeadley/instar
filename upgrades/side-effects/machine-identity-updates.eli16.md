# Machine Identity Updates Are Applied Consistently

**Change class:** correction — corrects: observed: a review found that updates to a machine's stored identity records were not applied in one consistent order in every case — surface: ordinary machine identity updates are numbered, an interrupted update resumes when its records agree, and an update whose completion could not be confirmed says so

## What this is

Each computer that runs an agent has its own identity: a few small files that say which computer it is and which keys belong to it. Now and then these files change, for example when a key is replaced. A review found that such changes were not applied in one consistent order in every case.

## What changes

- An ordinary change gets the next number before it touches the files, and is then marked complete.
- An ordinary change that was prepared against an older number is refused.
- An interrupted change resumes when its records agree. Otherwise further changes can stop until someone has repaired the store.
- If a change was made but the completion mark could not be written, the answer says that the change was made and must not be repeated. At startup the log carries the warning.

No routine action is needed. If a warning says a change was committed, do not repeat it. Check storage before continuing.

## Known limits

It has been tested with real files and with writes that were made to fail, not on a running agent. A sudden loss of power, files edited by hand, and an older and a newer version writing to the same folder at the same time were not tested. If the numbered records are damaged, further changes can stop until the store has been repaired.

## How to undo it

Stop every writer, reconcile pending work and keep a consistent snapshot of the store before reverting.

## Seen before

- **Searched:** main's history of src/core/IdentityStore.ts and src/core/AppRecordSignatures.ts, and pull requests in every state that name the identity store.
- **Found:** 2026-08-31, #1997 (machine identity recovery), 2026-10-10, #2159 (lease renewal, with changes to the store), 2026-11-01, #2546 (signed records for app messages) and 2026-12-09, #4462 (machine-local pairing policy).
- **Differs:** those changes added recovery, lease and signature behaviour. None of them numbers the updates to the stored identity.
