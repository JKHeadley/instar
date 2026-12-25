On 25 December, within eight hours of the last repair, the command guard refused ten commands that only named `gh` in a note or a search, because the same command held a substitution, usually a time stamp. In the seven days before, this rule refused 189 commands on one machine.
A clock with a plain format is now read as a plain word; every other substitution is judged as before.
Left out: a clock without a format, a list of files, and any rule about search patterns.

# The command guard reads a plain clock as a plain word

**Change class:** correction — corrects: observed: on 25 December, within eight hours of the last repair, the command guard refused ten commands of seven sessions that only named the GitHub program in a note or a search, most of them beside a time stamp — surface: command guard, pull request check

## Summary of the change

Tier 1. In the pull request check of `dangerous-command-guard.sh`, one line replaces a clock with a plain format by a plain word before the check for substitutions. A clock is `date`, with or without `-u`, and one format that starts with a field that always prints and in which letters stand directly behind a percent sign or are `T` or `Z`. A space counts only inside a quoted format, and no letter, digit or underscore may touch the clock. The line stands in both copies that carry this check, the one for new agents and the one written at an update. The setup template has no such check.

## Decision-point inventory

One: does a command that names `gh` hold a substitution that could hide a merge. A plain clock no longer counts as one.

## 1. Over-block

Less than before. A clock without a format and a list of files beside the name stay refused. About 25 older cases of the test table use a clock without a format, and none of them had to change.

## 1b. Simplest robust route

Telling sessions to ask for the time in a command of its own was the state until now, and ten refusals in eight hours show that it does not hold. A rule that recognises notes and quoted search patterns would need to know what each command does with its text: a note can be a script that the same command starts. Naming the one harmless substitution needs no such knowledge.

## 2. Under-block

A format may hold any words, so `date` can print a command. Therefore only letters behind a percent sign, and `T` and `Z`, are allowed. No output of such a format is a word for merging.

Output that vanishes is the second danger. The shell drops a line break at the end and splits at spaces, so a clock that prints only those joins or parts the words around it, and the check would read other words than the shell. An earlier draft let an admin merge through that way. Therefore the format starts with a field that always prints, a quoted one also ends with such a field or with `T` or `Z`, and nothing may be glued to the clock.

Two things follow that are not merges:

- A real call that changes something, for example closing a pull request, was refused beside a clock and is now judged as it is without one. It passes in both cases.
- Somebody who first redefines `date` as a function, names the time zone after the word, or changes how the shell splits words, all in the same command, can still get other words past the check. The same is true of the fixed key read. It needs intent and does not happen by accident.

After the replacement every later check runs on the rest of the command.

## 3. Level-of-abstraction fit

It stands directly behind the same step for the fixed key read and before the check it corrects.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the guard holds a deterministic block on merges. The block stays; one text that cannot be a merge leaves it.

## 4b. Judgment-point check

No judgment by a model is added.

## 5. Interactions

The other checks of the hook read the command from its own variable and see the original text. Only this check's own copy is changed.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Unchanged.

## 6c. Delight the user

Unchanged.

## 7. Multi-machine posture

Each machine writes the hook at its own update. An older machine refuses such notes until then.

## 8. Rollback cost

A revert and an update. Nothing is stored.

## Self-action

None.

## Related work

#5128 let plain reads and the fixed key read pass, #4971 plain pull request reads, #4951 literal arguments and named cleanup folders.

## Seen before

Yes. The guard has refused harmless commands of other shapes; those repairs are in #4763, #4920, #4951, #4971 and #5128. #5128 named a clock in a note as left out; this change takes it up after the count above.

## Class-Closure Declaration

unbounded-self-action: n/a, no loop, timer or retry is added.

## Tests

Twenty-two new rows and one changed row in the table of `dangerous-command-guard-fail-closed.test.ts`, each run against both copies of the real hook. Five must pass: a note naming a path that ends in `gh`, a note with a time stamp in UTC, two searches with a quoted format, and a message written through a here-document. They are refused on the code before this change. The first of them is the changed row: it stood in the table as refused, and that was the fault itself. Eighteen must stay refused: eight with a line break, a tab or a space from the clock that joins or parts words of an admin merge; a format that spells a merge, a quoted format that spells a merge command, a format with a variable, a space in an unquoted format, an option that names a file, one more command inside, another substitution beside the clock, found text that is run, an admin merge behind a clock, and a clock as an argument of an admin merge. Five more cases compare a close, a comment, a green merge, a merge with red checks and an admin merge beside a clock with the same command beside a written time: the verdict must be the same. For the green merge the case holds only that both verdicts are equal; for the other four it also names the expected one. No integration or e2e test is added: no route, setting or stored data changes.

## Second-pass review

**Reviewer:** Echo's session for identity and security levels, which owns the guard, and Echo's session that built #5128, neither of them the author. The first found that a space in an unquoted format hands the clock a second argument. The second found that a clock which prints only a line break or a space joins the words beside it and lets an admin merge through. Both gaps are closed in this version and stand in the table. The first reviewer ran the clock cases on both copies and passed this version.

## Constitution check

One run at 09:56 Pacific on 25 December on the side-effects record and the patch, by the session for constitutional alignment, 112 standards, two advisory findings, no change made.

- **"Cross-Machine Coherence" (Rule 31):** older machines keep refusing this form until their update. That is wanted: a refusal costs one repeat, and each machine writes the hook at its own update.
- **"Bug-Fix Evidence Bar" (Rule 70):** the evidence is the real hook run on both copies, not a live conversation. After the installation one note with a time stamp is written on an installed agent, and the refusals of the next day are counted.
