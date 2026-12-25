# A job tied to an unknown machine is named: side effects

**Change class:** correction — corrects: observed: a report (dc336394) showed three jobs dead on 24 and 25 December 2026 because they were tied to a machine name that no machine has — surface: src/scheduler/JobScheduler.ts

Tier 1. Runtime file: src/scheduler/JobScheduler.ts and src/commands/server.ts. Test file: tests/unit/JobScheduler.test.ts and tests/e2e/boot-census-wiring.test.ts.

- **Harm removed.** A job can be tied to one machine by its name. Three jobs were tied to a name under which no machine is registered. They ran nowhere for two days. The list showed them as switched on, and the log only said that some jobs belong to another machine.
- **Smallest change.** At the start of the server a warning names each such machine name and beside it the machines that exist. If the name is only the nickname of a machine, the warning says whose.
- **Left out on purpose.** Which job runs where. Nothing is refused, no job is changed.
- **Over-block and under-block.** None. It is a warning in the log.
- **Failure.** If the register cannot be read or is empty, no warning comes and the jobs run as before.
- **Does the server wait?** No. The register is one small file, read once at the start and only if jobs were skipped.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine checks against its own copy of the register and warns for itself. Machines that were removed for good do not count as known.
- **External surfaces.** One more warning in the log of the server, on every start, as long as such a job is there.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the place where jobs of other machines are skipped, the list of saved machines, and the order in which the server starts its parts.
- **Found:** the line that skips such jobs already exists; the warning stands beside it. The list of machines is read from the saved register, because the live list is built only long after the jobs have started.
- **Differs:** a refusal was considered and left out. A machine may be added later.

## Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests, but the tests ran separately. They fail without the repair and pass with it; both results stand in this record.
- **Does silence look like "all is well" when the register cannot be read?** Nothing says "all is well". The line that names the skipped jobs comes in every case, as before. Without a register there is nothing to compare with, and a warning would then blame every correct name too.

## Framework generality

The same for claude-code, codex-cli, gemini-cli and script jobs: the scheduler decides before any of them starts.
