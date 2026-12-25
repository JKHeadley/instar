- **Harm:** a job can be tied to one machine by its name. Three jobs were tied to a name under which no machine is registered. They ran nowhere for two days. The list showed them as switched on, and the log only said that some jobs belong to another machine.
- **Smallest change:** at the start of the server a warning names each such machine name and beside it the machines that exist. If the name is only the nickname of a machine, the warning says whose.
- **Left out on purpose:** which job runs where. Nothing is refused, no job is changed.

# Side-Effects Review — Group: a job tied to an unknown machine is named

**Version / slug:** `group-a-job-tied-to-an-unknown-machine-is-named`

**Change class:** correction — corrects: observed: a report (dc336394) showed three jobs dead on 24 and 25 December 2026 because they were tied to a machine name that no machine has — surface: src/scheduler/JobScheduler.ts

## Summary of the change

The scheduler warns at its start about machine names of skipped jobs that are not in the saved register. It carries one finished repair of the start order (report fb-1a4fe61d). Tier 1, two runtime files.

## Composition

The single member is upgrades/side-effects/a-job-tied-to-an-unknown-machine-is-named.md, with its plain record upgrades/side-effects/a-job-tied-to-an-unknown-machine-is-named.eli16.md and its release fragment upgrades/next/a-job-tied-to-an-unknown-machine-is-named.md.

## Decision-point inventory

None. The warning decides nothing.

## 1. Over-block

None.

## 2. Under-block

An agent that has never registered a machine gets no warning, because there is no list to compare with.

## 3. Level-of-abstraction fit

Simplest sound route: the scheduler already sorts the jobs of other machines out here and knows their names.

## Framework generality

The same for claude-code, codex-cli, gemini-cli and script jobs: the scheduler decides before any of them starts.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The table of conversations is now made before the server clears away dead sessions; it reads only the saved state, which exists at that time. Everything that used it later finds the same object.

## 6. External surfaces

One more warning in the log of the server, on every start, as long as such a job is there.

## 7. Multi-machine posture

Each machine checks against its own copy of the register and warns for itself. Machines that were removed for good do not count as known.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A wrong machine name can be seen on the first start. One report, three jobs, two days. How many other agents have such jobs is not known; the warning will show it.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop. The warning repeats only with a start of the server.

## Evidence pointers

tests/unit/JobScheduler.test.ts and tests/e2e/boot-census-wiring.test.ts. One report, three jobs, two days. How many other agents have such jobs is not known; the warning will show it.

## Seen before

- **Searched:** the place where jobs of other machines are skipped, the list of saved machines, and the order in which the server starts its parts.
- **Found:** the line that skips such jobs already exists; the warning stands beside it. The list of machines is read from the saved register, because the live list is built only long after the jobs have started.
- **Differs:** a refusal was considered and left out. A machine may be added later.

## Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests, but the tests ran separately. They fail without the repair and pass with it; both results stand in this record.
- **Does silence look like "all is well" when the register cannot be read?** Nothing says "all is well". The line that names the skipped jobs comes in every case, as before. Without a register there is nothing to compare with, and a warning would then blame every correct name too.

## Second-pass review

**Reviewer:** Increasing Throughput, for the warning and for the start order, which it did not write. The three lines of wiring in the server are by this reviewer; Ladder Operations reads them with the package.

**Verdict:** PASS on the code after one repair, on 25 December 2026, by reading. It ran no tests.

1. The first version asked a list that does not exist yet when the jobs start, so the warning would never have come. Now it asks the saved register, and a test holds that order.
2. The names are compared exactly as the scheduler compares them, so a nickname counts as unknown.
3. A failing register gives an empty list and no warning; no job is affected.
4. The block that was moved uses only the folder and the saved state, which both exist at the new place.
