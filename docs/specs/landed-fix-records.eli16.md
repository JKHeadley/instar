# A failure-log record for every landed fix: the plain version

**What this is.** Instar keeps a failure log: a list of things that went wrong in our own building. Before anyone builds a fix, a lookup searches our history to see whether the same problem was fixed before, so we stop making the same mistake twice. The failure log should be the first place that lookup reads.

**What went wrong.** The failure log held 86 records, and almost all said only "CI Publish to npm failure", with no cause. A search for a real problem, such as "replies sent twice after a restart", matched nothing there, even when we had fixed exactly that a month earlier.

**What is new.** Every fix that lands on main now leaves one record in the failure log by itself. The record says, in plain words: what the problem was, what caused it, what fixed it, and which change carried it (number, commit, date). If the fix named earlier appearances of the same problem, the record lists those too. All of it is copied from text the fix already shipped: the "Change class" line every fix must carry, its side-effects review, and its "Seen before" section. Nobody types anything new.

**Refusals now close themselves.** Most of those 86 records were not failures at all: 54 were a check correctly refusing a pull request that was then fixed. When a later run of the same check on the same pull request passes, the record is now marked resolved with the note "passed on a later run". A failure on main is never closed this way, because a red main is a real failure.

**How it decides what a fix is.** Every change declares its class: a correction (a fix), a capability, or no behaviour change. Only corrections leave a record. One merged commit can carry more than one fix, and then each gets its own record.

**The safeguards.** The record writer only reads git history and only adds records. The one change to existing records is the close rule above: an open check refusal becomes resolved after a later passing run. Nothing is ever deleted. Running it twice does not create duplicates. Each field is cut at 300 characters, and anything that looks private (an email, a home folder path, a session name, a message id, a topic number) is removed even though the source text is already public. If a fix's text cannot be read, nothing is written and one line is logged. The records are marked resolved, so they are never counted as new failures when the system looks for patterns.

**Where it runs.** Wherever the failure log is already on, which today is the development agent. One setting switches it off.

**Open questions.**
- The lookup tool that reads the failure log is still a local tool of one session. It is not part of this change, so until it ships, other agents read the records with the failure list itself.
- Fixes that landed before this change are not back-filled beyond the newest 150 commits. A one-time back-fill could be run later if the older history turns out to be worth it.
- Totals in the failure analysis now include landed fixes. If that makes the totals harder to read, the analysis could show them separately.

**What to decide.** Nothing. One setting, or one revert, undoes it, and the records already written stay as harmless resolved rows.
