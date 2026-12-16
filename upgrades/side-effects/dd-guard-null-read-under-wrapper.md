# Side-Effects Review — a dd read into /dev/null under a known pass-through wrapper is not refused as catastrophic

**Version / slug:** `dd-guard-null-read-under-wrapper`
**Date:** `2026-12-15`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Jobs and Projects (non-author)`

**Change class:** correction — corrects: observed: on 15 Dec 2026 the dangerous-command guard refused, as catastrophic, a Disk Steward read-only timing probe that ran dd under perl's alarm wrapper and wrote only to /dev/null, because the perl word made the command text a hand-off and the hand-off fallback matched the plain dd rule pattern — surface: src/core/dangerousCommandAnchor.ts and src/templates/hooks/dangerous-command-guard.sh, is_real() hand-off fallback for the dd rule

## Summary of the change

The guard keeps command text it cannot treat as a plain parsed command in LEGACY and refuses on any plain pattern match there. A command whose first word hands text to another program (perl, sh -c, env and so on) lands in LEGACY even when the guard parsed it fully, so a harmless dd read wrapped in a timer was refused with no approval possible. For the dd rule only, is_real() now lets such a command through when dd_null_read_under_alarm() proves every condition below; every other rule, and every other case of the dd rule, is unchanged.

Conditions, all required:
1. Every LEGACY text is a readable, fully parsed text kept there only because it hands off (new HANDOFF_TEXTS list; len(LEGACY) must equal len(HANDOFF_TEXTS)). Parse failures, unreadable input and opaque interpreter text keep the refusal.
2. With the known wrappers removed (perl -e 'alarm N; exec @ARGV', sh|bash|zsh -c, env, nohup), nothing in the text hands off any more. python -c, eval, xargs, sudo, watch and a variable in command position keep the refusal.
3. Every redirect that opens a file for writing (>, >>, >|, &>, &>>, <>, or >& / <& to a name) targets exactly /dev/null, since the shell creates or truncates it before dd starts. Only a plain input redirect and duplication onto descriptor 0, 1, 2 or a close open no file. The scanner now records each redirect's operator in a new REDIR_OPS list for this; REDIRS and the scanner's other behaviour are unchanged.
4. Every parsed command holding a dd word runs exactly one dd, the literal word, preceded only by recognised wrappers (perl alarm, timeout N, env with literal assignments, nohup, nice), with at least one of= and every of= exactly /dev/null (not //dev/null, /dev/fd/N, /dev/stdout, a variable, a file or a device).
5. Those parsed dd commands are at least as many as the plain pattern matches in the texts, so a match the parser did not see as a dd command (pdd, a quoted argument) keeps the refusal.

## Decision-point inventory

- is_real(), LEGACY fallback: for the dd rule only, a fully proven null read no longer returns True. All other rules return as before.
- scan(): records (operator, target) for each redirect in REDIR_OPS. No decision changes in the scanner.

## 1. Over-block

Narrower than before for the dd rule only: null reads under the listed wrappers now pass. Still refused that a person might expect through: a null read under sudo, watch, xargs or an unlisted wrapper; /dev/fd/N or /dev/stdout as the output; a redirect of dd's own output to a file.

## 2. Under-block

The exception only opens where every dd the parser sees is proven to write only to /dev/null and no file is opened for writing. Review found three holes in earlier versions (parse failures counted as hand-offs, a wrapper separate from the read, an output redirect to a file truncating it); each is closed and has refusal rows in the shared table.

## 3. Level-of-abstraction fit

The fix sits in the dd rule's fallback where the false refusal arose, using the parse the guard already does. The anchor source and the installed shell template stay byte-identical in their changed lines.

## 4. Signal vs authority compliance

The guard remains the authority. The change narrows one false positive with proof from the parse; no new authority.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

The hook template is installed by the normal migration path that always overwrites built-in hooks. The shared case table (tests/helpers/dangerousCommandGuardAnchorCases.ts) runs every row against all three guard writers, as raw text and as a tool-input record.

## 6. External surfaces

None beyond the guard's verdict on these commands.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

Each machine's guard is local; behaviour is the same on every machine once installed.

## Review fix (group E, 15 Dec 2026)

A non-author review of the group found that the exception ignored words the scanner cannot resolve. `sh -c 'dd if=image.iso of=/dev/null "$@"' x of=/dev/sdb` and `env LC_ALL=C dd if=a of=/dev/null $X` were allowed in wrapped form, though the expansion can add a second `of=` (GNU dd uses the last one). The exception now turns off when any word of a dd command, its wrapper words included, holds an unresolved value. Unquoted `if=$f` was decided the same way on purpose: it can split into extra words, and the scanner reads a quoted `"$f"` the same as an unquoted one, so both keep the refusal. A path written out in full still passes. The allowed row that used `if=$f` now writes the path out, and six refusal rows were added: the two review cases, a command substitution, unquoted and quoted `$f`, and an unresolved env value. Both source copies carry the identical line. All 185 shared cases pass against the hook script offline.

## 8. Rollback cost

Revert the commit; the next update reinstalls the previous hook text. No state or config change.

## Migration parity

Built-in hook scripts are always overwritten on update, so existing agents receive the template change. No config change.

## Unverified, stated plainly

Checked statically against 58 cases through the guard's own Python and by the Mini screen (unit 3299/3299, integration 57/57, e2e 1/1). Not exercised: shells other than the scanner's model of POSIX quoting, and wrappers outside the listed set, which stay refused.

## Seen before

- **Searched:** the flake-class file, open pull requests touching dangerousCommandAnchor or the guard template, recent guard history on main.
- **Found:** (searched 2026-12-15) earlier anchoring work that moved patterns onto the parsed command and target; nothing on the hand-off fallback for dd.
- **Differs:** the first exception inside the hand-off fallback, limited to the dd rule.

## Conclusion

A read-only dd timing probe into /dev/null is no longer refused as catastrophic; every write, every unproven shape and every other rule keep their refusal.

## Second-pass review

**Reviewer:** Jobs and Projects (non-author), 15 Dec 2026: CONCUR b8a4f37c, static (ef561d17). Held four earlier versions: parse failures and unreadable input in LEGACY, quote splitting and unproven descriptors (v1); wrapper and read attributed only by global counts (v2); an ordinary output redirect to a file allowed (v4). Each fixed with refusal rows. Agreed that independently proven null reads need not share one invocation. Verified both source copies byte-identical and the diff hashes. Rebased onto the guard heredoc cleanup (80adb95a) with one conflict hunk: Jobs CONCUR on the rebased head, static (f6ab3fca): both lists take the same post-cut text, and unreadable input, a cut prefix that no longer hands off or a failed scan each leave an unmatched LEGACY row that turns the exception off.

Group E review fix (unresolved words): Identity and Security Levels (non-author) CONCUR, 15 Dec 2026: matched the fix diff to the worktree, confirmed both source copies carry the same function block, and ran the seven changed table rows against the unmodified worktree hook as raw text and as tool-input records: all 12 refusal checks and both written-out-path allowance checks passed.
