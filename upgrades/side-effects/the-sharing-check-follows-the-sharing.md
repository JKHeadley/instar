# The check between an agent's computers reports the sharing of error reviews as it is: side effects

**Change class:** correction — corrects: observed: a second reading found that the comparison between computers resolved the sharing of error reviews by the development-agent rule, not by the rule of the sharing itself — surface: the coherence comparison between paired computers

Tier 1. Runtime file: src/core/machineCoherenceManifest.ts. Test file: tests/unit/machine-coherence-manifest.test.ts.

- **Harm removed.** An agent that runs on several computers checks whether they are set up alike. For the sharing of error reviews that check used another rule than the sharing itself. A computer that shares could be reported as off or as only practising: a difference that does not exist, or a real one that stays hidden.
- **Smallest change.** The check now asks the same function that decides whether the sharing runs. It answers live, practice or off.
- **Left out on purpose.** The sharing itself, its settings and every other line of the check stay as they are. Nothing is switched on or off.
- **Over-block and under-block.** None. The check reports and never blocks anything.
- **Failure.** If the settings hold something the sharing itself would not accept, both say off.
- **Does the server wait?** No timer, call or extra read. The value comes from settings the check already holds.
- **Layer and authority.** A report only. It changes no setting and starts no sharing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer describes its own settings with this rule, and the comparison sets those descriptions side by side. A computer on an older version still uses the older rule until it is updated, so a false difference can show between the two until then.
- **External surfaces.** No new route, setting, log line, message or screen element. One value in an existing report can change.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

## Seen before

- **Searched:** the comparison between computers, the rule that gates the sharing, and the list of compared features.
- **Found:** the comparison already has own cases for features whose rule is not the development-agent one; the sharing of error reviews was missing among them.
- **Difference:** it now has its case and calls the existing function.

## Constitution check

One completed run, 113 standards, no possible point.

## Framework generality

The same for every agent framework.
