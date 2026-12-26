# Side-Effects Review — The merge check starts where a merge is written

**Version / slug:** `group-landing-where-it-is-written`
**Change class:** correction — corrects: observed: in the first two hours after its last correction the command guard refused 15 commands under its merge rule; 14 of them only read, or wrote a note or a message, and the last is unexplained; none was a known merge — surface: command guard, the check of a merge

- Harm and count: in the first two hours after its last correction, on 26 December, the merge rule of the command guard refused 15 commands. 14 only read, or wrote a note or a message; one is unexplained. Each cost 15 seconds to a minute. Since 15 December the rule has refused 1,321 commands and let 13 merges through.
- Smallest change: the question is turned round. The check begins only where a merge is written, or where the action is filled in while the command runs. There it is as strict as before. The three lists of harmless forms that had grown since 22 December are removed.
- Left out: the contents of script files that a command only starts. They were not read before either.

## Decision-point inventory

One existing check in one hook: may a command run that could merge a pull request. No new check. The question in front of it is new: is a merge written here?

## 1. Over-block

Less is refused than before. Still refused although harmless: a text that quotes the merge command, if it stands in the same command as a substitution and does not go into a `.md` or `.txt` file; and a pull request action from a variable, also when the variable only ever holds a read.

## 2. Under-block

- 251 of the 305 earlier cases are unchanged and 54 turn from refused to allowed. 37 of the 54 are reads, notes and variables that only share the name. 17 write, but are no merge: 3 comments, 2 creations, 1 edit and 3 closings of a pull request, 1 restart and 1 cancelling of a run, and 6 calls of the interface on an issue or a pull request. The command text of all 305 is unchanged.
- The new question names which writes may pass beside a substitution, not which are refused. The rest is judged by the old check.
- How sure this is: the author wrote 43 more texts; four passed at first and are closed. Another session wrote 115 in two sets without knowing the author's. In the first set six showed something to repair, in the second five; all eleven are closed, with cases of the same kinds. That is a trial, not a proof.
- The first complete run showed a gap that the trials had missed, because they judged only the inner check and not the whole hook. It is closed, and since then every text is judged by the whole hook.
- In the independent comparison, every operation that was refused before and needs protection remained refused. The check examines command text and cannot guarantee the behavior of arbitrary scripts.
- A text with more than a thousand places to read goes to the full check at once, so the time limit of an engine cannot end the hook first. The slowest of 21 large texts took 0.3 seconds.

## 3. Level-of-abstraction fit

The question stands in front of the old check, in the same program. What it lets go on is judged by the old code. Three exceptions of 22 to 26 December that sat inside the old check are removed.

## 4. Signal vs authority compliance

The hook keeps its existing authority to refuse. See docs/signal-vs-authority.md. No model takes part.

## 5. Interactions

The check of a real merge (green checks, named pull request, named repository, no bypass) is untouched. The rules for removals, hard resets, forced pushes, databases and secrets are untouched. The same text stands in the source for new and for updated agents; the tests run both copies.

## 6. External surfaces

Five new reasons can stand in the refusal: an action filled in at run time, a merge kept as text and run later or elsewhere, a command put together from parts, a merge by the web interface without `gh`, and words handed over by `xargs`. Each says what to write instead.

## 7. Multi-machine posture

Each machine writes the hook at its own update. Until then it refuses as before.

## 8. Rollback cost

Revert the commit and update. Nothing is stored.

## Class-Closure Declaration

`unbounded-self-action`: n/a, no loop, timer or retry is added.

## Seen before

Five earlier corrections of the same check, each of which added one more harmless form. The last one asked whether protecting the merge at the merge itself would make the search needless. This change is the answer: it removes the lists instead of adding to them. The refusals are counted for one week after the installation.

## Constitution check

One run at 07:40 Pacific on 26 December on the side-effects record and the patch, by the session for constitutional alignment, 113 standards, five possible findings. After it the condition under which the hook starts this check was widened and one sentence was reworded, because a test run had found a gap. That touches none of the findings; the text was not checked a second time.

- **"Signal vs. Authority":** true of the hook as a whole, and older than this change. It refuses by patterns in the text. The change takes 54 judged forms out of its reach and adds refusals only for forms that write a merge or fill its action in at run time. Such a refusal costs under a minute: the action is written out, or the text goes into a file.
- **"Judgment Within Floors":** true, a harmless command can still be refused, for example a very long one. A judgment by a model inside the hook would need more time than an engine gives it. What the numbers cost is counted: refusals and how many were real, for one week after the installation.
- **"Never Silently Cut the Data a Decision Depends On":** a fair finding. The hook must answer within seconds, and an engine lets a command run when its hook is late, so the search is bounded. The bounds were set by measuring large texts, not derived from a rule. A text with very many places goes to the full check; the other bounds are noted as a known limit with the session for identity and security levels.
- **"Verify the State, Not Its Symbol":** true for one name. A text file that goes to a reply script counts as text because of the script's name. The contents of started scripts were not read before either.
- **"Occam's Razor":** the question was asked before this change, as the last correction promised. The code host's own rule for the main branch is read daily and stays the second wall. It exists only where a repository has set it up, so the check in the hook stays for the others. The change removes the three lists that had grown by one harmless form at a time.

## Second-pass review

**Reviewer:** the session for identity and security levels, which did not write the change. Code read on 26 December 2026; pass at fa07aa7d, by reading and by comparing the judged texts, without running a command.

Identity verified that both guard writers have identical changes and that all 305 original command texts remain, with 251 expectations unchanged and 54 approved changes for operations that do not merge a pull request.

Identity reviewed the corrected hook dispatch in both writers and the added local merge control. The measured comparisons cover the tested cases.

1. The first form let other writes pass that the old check had refused. Now the change names the few writes that may pass; the rest goes to the old check.
2. A text file counted as text when any script took it. A file extension is no proof of that, so only named readers count.
3. A third session wrote 115 texts of its own for the check; what they showed is closed.

## Framework generality

The guard hook is the same for claude-code and codex-cli; it reads the text of a command and has no branch for one program.
