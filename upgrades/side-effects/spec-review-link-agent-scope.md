# Side-Effects Review — SPEC_REVIEW_LINK skips only a proven-local session handoff

**Version / slug:** `spec-review-link-agent-scope`
**Date:** `2026-12-08`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `Claude Opus 5.5 fresh-context reviewer subagent, Small Failures session (13:03 PT, on the first, list-based form: CONCUR-WITH-NOTES, notes applied); non-author correctness read by Gap Fixes Go Live per Chief c62a6c05 (13:08 DO-NOT-CONCUR on the list form, 13:10 CONCUR on the widened list). The Chief ruled at 13:26 that the exemption must be proven-local, not a list of known remote sinks, which is the form below. Then: Gap Fixes Go Live adversarial reads through five forms, ending CONCUR on the pinned tree 36d67eb6 (13:52, 90 probes; 30b53490); Identity and Security Levels ACCEPT on 36d67eb6 under the Chief's stated model, with the altered-shell residual named (13:58, 62eec983); Chief decision A (9523063e) and settle (14:00:09).`

## Summary of the change

Changes:
- one hunk in `src/templates/scripts/convergence-check.sh`, section 8 (SPEC_REVIEW_LINK);
- tests in `tests/unit/convergence-check.test.ts`;
- one awareness entry, `src/data/awareness/pinned-session-handoff.md`, which teaches the exempt form.

The rule's design-document detection is skipped only for one pinned handoff form, proven from the command text alone by a python3 shlex parse inside the script. Every simple command must be:

```
command /usr/bin/curl -q <options> http://127.0.0.1[:port]/messages/send
```

Requirements:
- **The binary is named exactly.** `command` plus the absolute path selects the real `/usr/bin/curl` on an unaltered session shell. It is not a defence against an altered one: see the named residual below.
- **Config and proxies are switched off.** `-q` must be curl's first argument, which makes it ignore any curlrc. `--noproxy '*'` must be present, which overrides every proxy variable.
- **The address is fixed.** `127.0.0.1` only, never `localhost`, which keeps `/etc/hosts` out of the picture.
- **Options are limited** to `-s`, `-S`, `-sS`, `-f`, `--fail`, `--silent`, `--show-error`, `-X POST`, `-H <v>`, `-m`/`--max-time <seconds>`, plus EXACTLY ONE `-d`/`--data`/`--data-binary`/`--data-raw`/`--json <v>`.
- **The body is inline and local.** It may not be `@file` or stdin, and it may have no duplicate keys anywhere, so the check never depends on two JSON parsers agreeing about which value wins (Gap Fixes, 13:40). Its `to.machine` must be `"local"`, which the router delivers only on this machine (`MessageRouter.ts`, `to.machine` contract), so nothing leaves it.
- **Exactly one positional.**

Several such sends may be joined by `;` or `&&`, and nothing may follow them. The only redirects allowed are `N>&M` and `N>/dev/null`.

Anything else keeps the rule armed, exactly as before the change:
- bare or relative `curl`, even the previously documented form;
- an absolute curl without `command`, or another curl binary;
- `-q` not first, no `--noproxy '*'`, or `localhost`;
- any other program, including `head`, `tail`, the node helper and python;
- any variable assignment or prefix;
- any other option, or a second positional;
- any backslash anywhere: an escaped quote would hide a real redirect from the quote scan (Gap Fixes, 13:38);
- any other redirect, a pipe, a heredoc, `$(...)`, backticks or process substitution;
- `/dev/tcp` or `/dev/udp`;
- parentheses or braces outside quotes, `||` or `&`;
- an unclosed quote or a parse failure;
- `python3` missing.

**Why the form is pinned in the text** (Identity 52906dc7, Gap Fixes ddf64d16, Chief decision A, 13:45:06 PT). The hook runs in its own bash. Claude Code runs each command in a shell restored from a snapshot of the user's profile, so PATH, functions, aliases, a curlrc or proxy variables can exist there that the hook can never see. Inspecting the environment from the hook therefore cannot prove what `curl` resolves to. A form that pins everything in the command text can be proven against everything in the command text, and only that.

**Which form sessions use.** The awareness entry teaches the pinned form for handoffs that name a design document. It reaches every agent on update, with no migration. The general handoff example in the PostUpdateMigrator guidance is unchanged: a handoff that names no design document never meets this rule, so it doesn't need the pinned form. The taught command, filled in, was run through the shipped script and is exempt. It also runs against a live server (`/health` answered 200 with the same flags). Sessions that send any other way keep today's behaviour, which is safe.

**Size.** The entry's title, "Pinned session handoff", adds 24 characters (with its separator) to the core capability list, against a limit of 84,000 (`CLAUDE_MD_CORE_BUDGET_CHARS`). The body goes to the reference files. The change rides behind the core trim in #4430.

History. Five forms in one afternoon:
1. A list of known operator markers.
2. The same list, widened by two reviews.
3. A general allow-list (13:29). Gap Fixes' adversarial read broke it with 11 of 13 crafted commands, and Identity agreed.
4. The smallest form for the documented bare curl (13:36). It added a local-only body (Identity, 13:36), refused backslashes and refused duplicate keys. Gap Fixes concurred after 52 probes.
5. This pinned form. Identity held that bare curl can't be proven to be the real binary or free of ambient config, and the Chief chose the pinned form (decision A, 13:45:06 PT) over ruling the guard down.

Probes on this tree, run against the shipped script:
- Gap Fixes' 52 (probe3265, b, c and d): all fire, since none uses the pinned form.
- My 20 pinned-form cases: 3 pinned sends pass, and 17 fire. Among the 17 are the old bare form, a missing `command`, `-q` not first, no or partial `--noproxy`, `localhost`, no scheme, a relative or other curl, a trailing `head`, a pipe between sends, cross-machine, a proxy option, a variable prefix, a backslash, a second URL and a redirect.

Origin: four false blocks on 8 December, all on agent-to-agent handoffs that named a design document. The One Decision Card session was blocked at 12:59 and 13:00 (report ff783400), and Small Failures was blocked twice. The rule's own header says it exists for operator spec handoffs.

## Decision-point inventory

One decision changes: whether SPEC_REVIEW_LINK can fire on a given outbound command. It is now skipped only for the documented curl handoff to localhost /messages/send, with printf/echo/cat feeding it and head/tail after it.

## 1. Over-block

Reduced, but only for the proven-local form. A handoff written another way, such as a heredoc, a loop, a shell function or an unlisted program, is still checked as before. That's a deliberate fail-closed choice: the false block remains for those forms, but nothing new is blocked.

## 2. Under-block

- **Can a message that reaches a person or leaves the machine skip the rule?** Only if the whole command is the pinned form. In that form, on an unaltered session shell, the only program is the real `/usr/bin/curl`, named by `command` and its absolute path. It ignores any curlrc (`-q` first) and every proxy variable (`--noproxy '*'`). It sends to `127.0.0.1` `/messages/send`, with no connect-to, resolve, URL, config, output or upload option. Its single inline body is addressed to `to.machine: "local"`, so the router delivers it on this machine only, to an agent session, never to a person and never to another machine. Another agent on the same machine is inside the boundary (Identity, 52906dc7).
- **Probes that fire, run against the shipped script and also in the unit tests:**
  - every bypass class Gap Fixes named: curl options and positionals, program identity, assignments, python and redirects;
  - every ambient-resolution case Identity named: a missing `command`, a relative or other curl, `-q` not first, no `--noproxy`, `localhost`;
  - pipes, `||`, background jobs, subshells, brace groups, tee, heredocs, command substitution, `/dev/tcp` and unclosed quotes;
  - handoffs combined with operator, app, Threadline or agent-relay routes.
- **Named residual** (Identity 62eec983, accepted under the Chief's stated model cde85399, 13:58:09 PT). Ambient shell aliases/functions loaded from the session profile can replace command words (including builtins and absolute paths), so no command-text-only rule—including the existing rule 8—proves what runs in an altered shell. That limitation is shared with rule 8 today; the exemption adds no new capability against that case. Rule 8 remains a missing-rendered-link check for a person-bound design sign-off, not an egress control. Gap Fixes tested on this host (56de86ed) that zsh and bash 3.2 run functions named `command`, `builtin` and even `/usr/bin/curl`. Main's unchanged rule 8 passes `ll 42` and `cat notes.txt`, either of which could be a rigged alias or function. A root-level replacement of `/usr/bin/curl` is likewise out of reach; on macOS that path is protected by System Integrity Protection.
- **Over-block left in place.** A handoff sent any other way still meets today's rule. That's deliberate.

## 3. Level-of-abstraction fit

The fix sits where the false decision is made, in the rule itself. It reads the same command text the grounding hook already passes in. A recipient-aware judgment would be the broader fix, which the constitution article "An LLM Gate Must Not String-Match" points toward. That's out of scope here. Within a deterministic rule, an allow-list that fails closed is the safe form.

## 4. Signal vs authority compliance

The rule is a blocking authority on outbound sends. Its scope gets narrower only where the command is proven local. No new authority is added.

## 4b. Judgment-point check

None added. The new condition is a deterministic parse of the command text.

## 5. Interactions

- **The grounding hook** (`grounding-before-messaging.sh`) is unchanged.
- **python3 dependency.** The proof runs in `python3`, which the grounding hook already uses. Where python3 is missing, the exemption is never granted, so the rule behaves exactly as before the change. Python is only the checker. A python command inside the checked text is never exempt.
- **Migration parity.** `PostUpdateMigrator` always rewrites `.instar/scripts/convergence-check.sh` from the template (around line 18861), so existing agents get the change on their next update. The inline fallback (`getConvergenceCheckInline`) contains no SPEC_REVIEW_LINK rule, so it needs no edit.
- **Other rules on the same send** still run on agent-to-agent sends exactly as before.

## 6. External surfaces

None. No route, config key or message format changes.

## 7. Rollback cost

A revert of one hunk. No state is written.
