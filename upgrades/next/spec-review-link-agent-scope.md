<!-- bump: patch -->
## What Changed
The pre-messaging convergence check has a rule (SPEC_REVIEW_LINK) that blocks a message handing a design document to the operator for review without a rendered link. It matched only words: a `docs/specs/*.md` path plus a word such as "review". The grounding hook sends every POST to a message endpoint through it, so it also blocked handoffs between an agent's own sessions over the inter-session message API (`POST /messages/send`). Those handoffs were not operator reviews. That happened four times on 8 December.

The rule now skips only one pinned handoff form, which the check can prove from the command text alone stays on this machine: `command /usr/bin/curl -q ... --noproxy '*'` sending ONE inline JSON body addressed to `"machine":"local"` to `http://127.0.0.1:PORT/messages/send`, with nothing after it. Any other form keeps the rule armed. That includes bare `curl`, which the check can't prove is the real binary, free of config files and proxies. So a handoff sent another way, and anything that reaches the operator or leaves the machine, is checked as before. A new feature note ("Pinned session handoff") teaches agents the form.

Existing agents get it on update: the migrator always rewrites `.instar/scripts/convergence-check.sh` from the template.

## What to Tell Your User
Nothing changes in what reaches you. Your agent's sessions were sometimes blocked from passing notes to each other when a note mentioned a design document. They no longer are, and anything sent to you is checked as before.

## Summary of New Capabilities
No new capability.

## Evidence
The shipped script, run directly:
- An independent adversarial set of 52 crafted commands: all blocked.
- 20 pinned-form cases: the 3 pinned sends pass, and 17 are blocked (bare curl, a missing `command`, `-q` not first, no `--noproxy`, `localhost`, a relative or other curl binary, trailing commands, pipes, cross-machine, proxy options, prefixes, backslashes, extra URLs and redirects).
- The command the feature note teaches, filled in, is exempt and runs against a live server.

Unit tests in `tests/unit/convergence-check.test.ts` cover these classes, fed to the script byte for byte.
