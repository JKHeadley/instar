# Side-Effects Review — Group: own GitHub program folder

**Version / slug:** `group-own-github-program-folder`

**Change class:** capability — ladder: not applicable: no setting or switch is added, and nothing changes until a file is placed for the agent

## Summary of the change

The server's lookup of the GitHub program tries an executable `~/.instar/gh-program/<agent>/gh` before the usual places. Tier 1, five lines of code in one runtime file.

## Composition

The single member is upgrades/side-effects/own-github-program-folder.md, with its plain record upgrades/side-effects/own-github-program-folder.eli16.md and its release fragment upgrades/next/own-github-program-folder.md.

## Decision-point inventory

- `resolveGhExecutable` — modify — invariant: a file is either there and executable or it is not.

## 1. Over-block

None.

## 2. Under-block

Git's own downloads and direct calls of `gh` elsewhere in the server are not covered.

## 3. Level-of-abstraction fit

The one function that already chose the program chooses it still.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The five-minute memory of the found program is unchanged. If the file is removed inside that time, calls fail until it ends. Two projects of one user whose folders have the same name share one place.

## 6. External surfaces

No route, setting or message changes.

## 7. Multi-machine posture

Machine-local by design: a network line belongs to one machine.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A small addition that lets a server on a bad line reach GitHub another way. Not yet run on a live server.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, attempt or schedule is added or changed; only which program an existing call starts.

## Evidence pointers

tests/unit/github-runtime.test.ts and tests/unit/github-runtime-wiring.test.ts.

## Seen before

- **Searched:** the history of src/core/githubRuntime.ts and its sister src/core/resolveGhBinary.ts, and the tree for the new folder name.
- **Found:** resolveGhBinary.ts accepts a path from a variable, for the project stage check only.
- **Differs:** the variable does not reach the server through its parent today; a file in a fixed place does.

## Second-pass review

**Reviewer:** an independent review agent that did not write the change; the non-author reviewer

The first version looked for the program inside the project's state folder. The reviewer held it: a file in the project would have been run with the agent's credentials. This version looks outside the project, in a place named after the agent, and a test shows that a file inside the project is never used.

Concur with this version. The reviewer read the patch, this record and the pull request text. They traced both direct GitHub calls of the landing script through the environment it inherits and found no way around the lookup. Notes, not blocking: git's own downloads are separate; two projects with the same folder name share the place; the relay is switched off by its port file. This was a review of the source only; the reviewer ran nothing.
