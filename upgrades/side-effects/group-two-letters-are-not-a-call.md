# Side-Effects Review — Two letters are not yet a call

**Version / slug:** `group-two-letters-are-not-a-call`
**Change class:** correction — corrects: observed: in the first hour after its last correction the command guard refused four commands that only named the letters gh beside a shell substitution and never called GitHub; two of them held the letters as the name of a variable and as a quoted search word — surface: command guard, commands that name gh without calling it

- Harm and count: in the first hour after its last correction, on 26 December, the command guard refused four commands that never called GitHub. They only held the letters "gh" beside a shell substitution. Each cost seconds to a minute.
- Smallest change: two forms no longer count as the program: a variable with this name that the same command sets to a plain word, and a quoted search word of `grep`.
- Left out: the letters in the text of a script that a command writes to a file (the other two of the four), and every rule about a real merge.

## Decision-point inventory

One existing check in one hook: may a command run that holds the program `gh` and a substitution. No new check and no new permission.

## 1. Over-block

Less is refused than before. Still refused although harmless: the letters in the text of a script that the command writes to a file, a variable that is set in a subshell or for one command only, any variable of this name beside a heredoc, and any text that also holds one of the words merge, xargs, parallel or eval.

## 2. Under-block

- The variable counts as a plain word only if every place that sets it is a statement of its own in the running shell, stands before the first use, and gives one plain word that is not the program. An assignment in a heredoc, a function, a subshell, a pipe, a quoted text, a condition or a loop does not count, because it may not run.
- Every use must be an argument of a reading command from a short list, or of a shell, Node or Python script whose name is written out. Where a command starts, behind another assignment, behind `env`, `timeout` and similar words, and behind any command that is not on the list, it is refused.
- `grep` must start a command itself, and only flags without a value may stand before the search word. The search word may hold no substitution, no variable, no separator and no parenthesis. A quote that ends before the program starts is one of the test cases and is refused.
- These are careful checks of patterns in the text. They count opening and closing words and do not prove what a shell will do. Where the count does not match, the command is refused as before.
- A second call in the same command is judged by itself, as before.
- A merge inside a script that is only started by the command is not seen, as before.

## 3. Level-of-abstraction fit

The check decides where the program stands. The change is made at that place and used for that one check only. All later checks read the full text.

## 4. Signal vs authority compliance

The hook keeps its existing authority to refuse. See docs/signal-vs-authority.md. No model takes part.

## 5. Interactions

The check of a real merge (green checks, named pull request, named repository) is untouched. The rules for removals, hard resets, forced pushes and databases are untouched. The same text stands in the source for new and for updated agents; the tests run both copies.

## 6. External surfaces

None. The notice text is unchanged.

## 7. Multi-machine posture

Each machine writes the hook at its own update. Until then it refuses as before.

## 8. Rollback cost

Revert the commit and update. Nothing is stored.

## Class-Closure Declaration

`unbounded-self-action`: n/a, no loop, timer or retry is added.

## Seen before

Four earlier corrections of the same check: plain reads were let through, then quoted arguments and reads of runs, then a written-out clock beside the program's name, then the fields that only read the merge state. All four kept the search for the two letters in the whole text. This change is the first at that search itself.

## Constitution check

One run at 02:13 Pacific on 26 December on the side-effects record and the patch, by the session for constitutional alignment, 113 standards, four possible findings. The program was not changed after it.

- **"Structure Decides Alone Only on an Exact Match":** true of the hook as a whole, and older than this change. The change adds no refusal. It takes two harmless forms out of an existing one.
- **"Judgment Within Floors":** true, harmless reads are still refused, for example a `grep` with a counted option. The lists are short on purpose: each form that passes has a real refused command behind it, and what is not on them is decided as before. Such a refusal costs seconds to a minute.
- **"Verify the State, Not Its Symbol":** true, counting opening and closing words does not prove what a shell does, and the record says so. For a script the change allows nothing new: the same command with the value written out in place of the variable already passes this check.
- **"Occam's Razor":** a fair question. This is the fifth correction of the same search. Protecting the merge at the merge itself could make the search for the letters needless, but it would replace the guard's design and is larger than this change. It is raised as a question of its own. The refusals are counted again one week after the installation.

## Second-pass review

**Reviewer:** the session for identity and security levels, which did not write the change. Code read on 26 December 2026; pass at c3b529a8, by reading and by judging the 43 new texts with both copies, without running a command.

1. The first form took `grep` anywhere in a command and options with a value. It now has to start the command, with flags that take no value.
2. An assignment counted although it stood in a text written to a file or in a branch that may not run. Both are refused now, each with its own cases.
3. The first form listed the words that start a program. The change now lists the few commands that only read, and refuses the rest.

## Framework generality

The guard hook is the same for claude-code and codex-cli; it reads the text of a command and has no branch for one program.
