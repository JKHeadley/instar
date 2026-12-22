Harm. One reset in a disposable repository escaped the guard. One remote cleanup and two local commands were reported wrongly refused.
Smallest change. Use the existing command reader to distinguish literal arguments, protected targets and plain text.
Left out. No live removal, no change to installed guards, and no alternate cleanup route.

# Command Guard Context

**Version / slug:** group-command-guard-context
**Date:** 2026-12-21
**Author:** Echo
**Change class:** correction — corrects: observed: the guard missed a reset and refused three safe commands — surface: shell command guard

## Summary of the change

Recognize literal commands and named cleanup targets. A literal argument list can describe an operation just as directly as a shell line.

## Decision-point inventory

The shell prefilter selects the existing reader. It checks direct Python process calls with literal arguments and classifies named paths and note text before applying existing rules.

## 1. Over-block

The three reported shapes should pass. Other remote options, compound shell input and complex expansions can still draw conservative refusals.

## 2. Under-block

A command built dynamically can escape static recognition. Paths are lexical. The reader cannot verify a remote machine or resolve links. A literal descendant can still contain valuable files.

## 3. Level-of-abstraction fit

Keep the change in the common command reader. A parity assertion covers the three writers.

## 4. Signal vs authority compliance

Recognizing a path supplies no permission to remove it. The caller remains responsible for the target.

## 4b. Judgment-point check

The hook applies fixed syntax checks. It never runs the input or infers intent from a process search.

## 5. Interactions

The built-in hook is refreshed on update. Existing guard levels and refusal logging continue.

## 6. External surfaces

No network request or API change. The remote command is input text only.

## 6b. Operator-surface quality

The first user-visible change is that the reported named cleanups and note can pass while a literal list reset is stopped at the existing level.

## 6c. Delight the user

An ordinary note can include a timestamp without losing its description of the refused operation.

## 7. Multi-machine posture

Each installation checks its own commands. Unupdated hosts retain prior behavior.

## 8. Rollback cost

Revert and refresh hooks. Reverting cannot restore files someone removed.

## Self-action

unbounded-self-action: n/a. The hook reads one input and schedules no work.

## Related work

The existing named cleanup check from #4920 supplies the target span logic.

## Seen before

- **Searched:** Command guard history, tests and the fail-closed specification.
- **Found:** The named local cleanup rule in 58bd81cb8f.
- **Differs:** This change covers argument lists, remote and hidden paths, process search and note text.

## Evidence pointers

The shared writer cases, Codex integration test and update lifecycle test exercise inert commands.

## Class-Closure Declaration

This covers the reported literal forms. Dynamic script analysis remains outside scope.

## Second-pass review

**Reviewer:** No Security Stalls

No Security Stalls concurred on c9976b4d after 91 text checks on the template. All 54 protected examples were refused and eight safe examples passed. The other 29 decisions were unchanged. A named relative descendant such as .instar/state now passes like its absolute form. An ordinary removal with a dot can incur an extra Python startup. The cost was not measured.
