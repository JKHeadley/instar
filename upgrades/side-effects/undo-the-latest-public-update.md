# The release team can undo the latest public update the same day: side effects

**Change class:** capability — ladder: not applicable: it changes only the release workflow, which a person starts by hand, and a revert takes it away

Tier 1. Runtime file: .github/workflows/promote-latest.yml and scripts/promote-latest.mjs. Test file: tests/unit/promote-latest.test.ts.

- **Harm removed.** If a faulty version became the default for new installations, the release workflow refused to restore the previous version. People could keep getting the faulty version until a newer release was eligible.
- **Smallest change.** Add an optional back request to the release workflow. Record the previous version on each forward move so the workflow can restore exactly that version.
- **Left out on purpose.** Agents that already installed the newer version keep it. An older record that omits the previous version cannot support an undo. Removing the back input leaves ordinary forward requests available.
- **Over-block and under-block.** An older record can identify the current version yet lack the previous one. The workflow then refuses to guess.
- **Failure.** If recording the move succeeds but changing the registry fails, the next request stops when the record and the registry disagree. The release team must resolve the difference.
- **Does the server wait?** An undo can happen the same day. After it, a forward move must wait until the next day in California.
- **Layer and authority.** The existing release account must start the workflow on the protected main branch. The workflow checks the package and its signatures before recording the move. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The registry holds the public tag. This workflow changes no installed copy on any computer.
- **External surfaces.** The release workflow adds an optional back box beside the required version. The agent has no new page or setting.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: The option is available when the workflow reaches the main branch. The first forward move recorded with both versions makes an undo possible. No agent installation is required.

## Seen before

- **Searched:** The release workflow and its decision script.
- **Found:** The workflow already recorded the destination and checked it against the registry.
- **Difference:** Forward records now also retain the exact previous version.

## Constitution check

One completed run, 113 standards, 1 possible point, answered here. The checker used the title, harm, smallest change and story.

- **Must the person type a version the workflow already knows?** Yes, on purpose. An undo changes what every new installation gets. The person names the version they expect, and the workflow goes on only if its own record says the same. A wrong guess about the newest move then stops before anything changes. The refusal names the version that does not fit.

## Framework generality

The same public tag applies across agent frameworks that follow it.
