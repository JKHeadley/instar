# Side-Effects Review — Group: Rejected scheduled jobs

**Version / slug:** `group-rejected-jobs`

**Change class:** correction — corrects: observed: one invalid job disappeared from the schedule without an explanation in the jobs response — surface: GET /jobs reports skipped jobs.json entries separately from accepted jobs

## Summary of the change

Harm. One scheduled sign-in check disappeared from the jobs list after validation rejected its required paths.
Smallest change. No setting exposes skipped entries. Return the loader’s existing list with safe fields so the scheduler and the report agree.
Left out. This changes no validation rules, schedules, retry behavior, separate job manifests or screens.

## Composition

JobLoader records safe rejection details. JobScheduler replaces the snapshot on each applied load. The jobs route serves that snapshot locally and by machine. The overview is in upgrades/side-effects/rejected-jobs.eli16.md.

## Decision-point inventory

The existing job validator remains the only authority for entry validity. The new fields explain its output.

## 1. Over-block

The change cannot prevent a valid job from running. A valid job may share a name with a rejected entry, so the report identifies the entry by position.

## 1b. Simplest robust route

Reuse the validation pass to avoid disagreement between disk and the running schedule. Keep.
Represent unknown results separately so older machines never imply a clean load. Keep.
Reparse the file on each request or scan log text. Cut.

## 2. Under-block

This covers individual validation failures in jobs.json only. A file that fails to parse does not replace the last applied result. Separate manifests and runtime failures have different reporting paths.

## 3. Level-of-abstraction fit

The loader knows the source index. The scheduler owns the last applied list. The server knows which peer produced each response.

## 4. Signal and authority

Under docs/signal-vs-authority.md this is a read-only signal. It cannot enable a job, retry one or change permissions.

## 4b. Judgment-point check

No interpretation of user intent is involved. A fixed reason distinguishes the rejected path field from other definition errors.

## 5. Interactions

A change to rejected entries alone replaces the report without rebuilding timers. Repeated loads replace the list. Neither queued jobs nor placement comparisons consume the new entries.

## 6. External surfaces

GET /jobs adds rejectedJobs. Each row contains a zero-based index, a fixed reason and an optional validated slug. The response excludes raw validation text, job bodies and paths. Missing diagnostics produce null. No new request, command or notification is required.

## 7. Multi-machine posture

Proxied on read. GET /jobs?scope=pool adds pool.rejectedJobsByMachine through the existing peer reads and cache. Old and offline peers get a null entry. Stale responses retain the pool’s freshness indicator.

## 8. Rollback cost

Revert this patch and install normally. No persisted data needs conversion.

## Conclusion

Tier 1. A reversible reporting correction to an existing route. The schedule and validator keep their current authority.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. This change initiates no action or retry.

## Evidence pointers

The sign-in expiry check at index 108 had a private required path. Loader and scheduler tests cover valid neighbors, repeated refresh and a refused trigger. HTTP and lifecycle tests cover peer compatibility, authentication and correction.

## Related work

JobLoader already reports each skipped entry to the console. JobScheduler already deduplicates log lines. The report takes structured data from the same validation pass.

## Seen before

- **Searched:** JobLoader, JobScheduler and the plain and pooled job routes on 003fec91.
- **Found:** The loader counted skipped entries locally and discarded the array. No setting exposes it through the job list.
- **Differs:** The scheduler retains a safe projection and the existing routes return it.

## Second-pass review

**Reviewer:** Independent scheduler and API reviewer (jobs_review)

Concur with the review under Rules 70 and 116. This is a narrow, reversible reporting correction. The scheduler reuses the loader’s validation result and updates it even when runnable jobs stay unchanged. Rejection details exclude raw errors, paths and job bodies. The tests cover refused execution, valid neighbors, unavailable peer data and correction through the authenticated server. I reviewed the staged code and tests without running them.

I confirm the correction classification and all three rulings in section 1b. Keep the existing validation pass, keep unknown results distinct from clean loads, and cut request-time reparsing or log scanning.
