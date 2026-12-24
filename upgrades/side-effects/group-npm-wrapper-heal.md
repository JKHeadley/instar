On a computer where a version manager provides npm, the database repair failed at every start (reported in July by the outside author of #1605; not seen on our Studio); the new case in `tests/unit/NativeModuleHealer.test.ts` fails on today's main.
Find npm's own JavaScript file before starting it, in the three places that start npm for this repair.
Left out: other places that start npm, the choice of the npm command, new settings and any new retry.

# The database repair works with a version manager's npm

**Change class:** correction — corrects: observed: the better-sqlite3 repair failed at every start on a computer where mise provides npm — surface: automatic repair of the database module

## Summary of the change

Tier 1. The outside author's change from #1605 on today's main. `resolveNpmInvocation` returns how to start npm under a given Node. `ServerSupervisor` and both repairs in `NativeModuleHealer` use it. Reworked for today's main: the repair commands now come from `betterSqlite3RepairAttempts`, which landed later in #4942, so that function loses its npm path and keeps its rule. The help text for a missing workflow file says `instar migrate --now`, because the plain form now waits for the next server start.

## Decision-point inventory

One decision: which file starts npm. The order is npm beside the target Node, the given npm if it is a JavaScript file, npm's file beside the shell script, known global places, npm itself.

## 1. Over-block

Nothing is blocked. If no npm is found, the repair stops with a reason, as before.

## 1b. Simplest robust route

No setting covers this. The server's start command already has a similar search; it does not take a target Node, so the shared function is new.

## 2. Under-block

A shell script in a layout none of the places covers is started directly. The pinned PATH then decides which Node it uses.

## 3. Level-of-abstraction fit

One function without state, used by the three callers.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the function only finds a file. The callers decide on success by loading the module or by npm's exit code, as before.

## 4b. Judgment-point check

No judgment. Only files on disk are read.

## 5. Interactions

The npm beside the target Node now wins over another npm that was found first. That is the npm belonging to that Node. The rule of #4942 stays: `npm install` runs only where package.json accounts for the module.

## 6. External surfaces

Two help texts change. npm contacts the same registry as before.

## 6b. Operator-surface quality

The advice after a failed repair names a command that exists.

## 6c. Delight the user

The memory comes back by itself after a Node update.

## 7. Multi-machine posture

Each machine repairs its own module with its own Node.

## 8. Rollback cost

A revert. No stored data changes.

## Self-action

No new loop or retry. The number of attempts per repair stays at two.

## Related work

#4942 chose the npm command that keeps other packages. This change keeps that choice.

## Seen before

Once, by the outside author on 24 July.

## Class-Closure Declaration

unbounded-self-action: not applicable. No new loop, timer or retry; at most two attempts per repair, as before. The defect itself, a program file assumed to be JavaScript, has no class of its own. The three callers share one function, and a test fails if the repair hands `bin/npm` to Node again.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. It read the draft against today's main, confirmed that all callers are carried and that the rule of #4942 is unchanged, and passed it.

## Constitution check

One run at 22:08 Pacific on 23 December on the side-effects record, 111 standards, one advisory finding, no code change. Afterwards only the first line, the class line and this section changed.

- **"Judgment Within Floors", the limit of two attempts:** the limit is older than this change and stays. The two attempts are two different ways, first the ready-made module, then building it from source. A failure that passes by itself gets its next try at the next start.
