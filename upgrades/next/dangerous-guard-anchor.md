<!-- bump: patch -->
## What Changed
The dangerous-command guard matched its patterns anywhere in the command text. It now reads the command the way a shell would and applies each pattern only where a command would really run it:

- A recursive delete is refused when its target is the root, a top-level folder of the root, or the home folder, in any spelling (split or reordered flags, quoted targets, a trailing slash or star, the home variable). A folder under them, such as a scratch folder in `/tmp`, passes. At safety level 1 the same holds for the current folder: the folder itself, its parent and its `.git` are refused, `./build` passes.
- `dd` is refused when it writes a device (`of=` a `/dev` path other than the null device and the standard streams). A read passes.
- Text inside a commit, tag or merge message, a heredoc body, an echo or printf string, a search pattern, or a request body sent with curl or gh is data, not a command. When that text is handed to a shell or another interpreter (piped into `bash`, a heredoc on `ssh`, `sh -c`), it is a command again and is checked.

The check lives in one place (`src/core/dangerousCommandAnchor.ts`) and is carried byte for byte by all three copies of the guard: the setup template, the copy a new agent gets and the copy every update installs.

Each refusal is now also recorded as one line in the agent's logs (time, session, which rule, and the command with secrets removed), so refusals can be counted and false matches checked. Recording never changes what is refused.

## Why
On 12 December the guard refused a session that was writing a brief which only quoted a pattern. The same substring match refused deletes of scratch folders under `/tmp`, every `dd` read, and commit messages or status notes that mentioned a destructive command. Each false refusal stops a session and usually sends it looking for another route, which is the opposite of what the guard is for.

## What Stays the Same
Every destructive form the guard refused before is still refused (a command that hands text to a shell, eval, ssh or another runner keeps the old match on its whole text), and the refusal texts are unchanged. A command the new check cannot read (an open quote, a heredoc with no end, a tool input with no command text) keeps the old plain match, and so does any run where the check itself fails, so a broken check never lets a command through. The literal-credential rule, the pull-request description rule, the SQL rules and the merge gate are untouched. Two things are slightly stricter than before: the root and home deletes are now also caught with split or reordered flags, and a device write with `dd` is caught even when no input file is named.

## What to Tell Your User
Nothing needs telling unless they noticed the false refusals. If they did: the safety check that stops destructive commands no longer trips over harmless ones. Clearing a scratch folder, copying a disk image, or writing a note or commit message that merely mentions a dangerous command now goes through. The dangerous commands themselves are refused exactly as before.

## Summary of New Capabilities
No new capability. Existing agents receive the corrected guard on their next update, because the built-in guard file is rewritten on every update.

## Evidence
`tests/unit/dangerous-command-guard-anchor.test.ts` runs all three copies of the guard. Table 1 (still refused): the root and home deletes in every spelling, making a filesystem, a device write with dd, a redirect onto a disk, the fork bomb, the data-loss flag, the migration reset, agent deletion, and the level-1 forms (force push, hard reset, clean, delete of the current folder, schema push, migrate deploy, the four SQL forms), each as a plain command and as a tool-input record. Table 2 (now allowed): deletes under `/tmp`, the home folder and the current folder, dd reads, commit messages that quote a pattern, heredoc bodies including one with a table drop, echo and printf strings, searches and request bodies. It also covers unreadable shapes keeping the refusal, the check failing closed, and level 2. `tests/e2e/sql-command-context-update-lifecycle.test.ts` proves the update path installs the check. These tests were written but not run on the build machine; the first run is the pipeline's.
