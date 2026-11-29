# Side-effects review: confined feedback commands find the Node install the sandbox allows

## What changes
`confinedEnv` (src/feedback-factory/execute/executePolicy.ts) builds the environment for every command the feedback executor runs inside the sandbox: canary probes, the dependency install and attempt test runs. It now puts the running Node binary's real directory (`confinedNodeBinDir`) first on `PATH`, and removes any later copy of that entry.

## Why
The sandbox read-denies the whole home directory and re-allows only the running Node install (`nodeInstallReadAllows`, by the real path of `process.execPath`).

On the Studio on 2026-11-28, the server ran `~/.instar/agents/echo/.instar/bin/node`, a link to `~/.instar/runtime/node-v24.14.1`, so that install was re-allowed. But the inherited `PATH` found `node` first in `/opt/homebrew/bin`, a symlink to a different install, `~/.instar/runtime/node-v22.23.5`, which stays denied.

Every confined probe therefore failed with "node: command not found" (sqlite-open, base-lint-gate, base-unit-smoke). The first live start, at 11:48, stopped as `profile-unenforceable`. The sandbox failed closed, correctly, but the executor could not work at all.

## What does not change
- The sandbox's read and write rules are untouched: nothing new is allowed. This only orders `PATH` so the already-allowed install is found first.
- Credential stripping is unchanged.
- If the real path cannot be resolved, `PATH` is passed through as before.

## Risks considered
- `npm` now resolves from the running install too. That is intended: it is the only npm the sandbox can read.
- A dependency install run outside the sandbox (depsCache's non-confined call) also gets the running Node first, which matches the Node the server itself uses.
- Rollback: revert.

## Tests
`tests/unit/feedback-factory/execute-units.test.ts`:
- `confinedNodeBinDir` follows a symlink to the real bin directory;
- `PATH` starts with that directory and does not repeat it further down;
- an unresolvable path leaves `PATH` unchanged.

The existing credential-dropping test pins its `PATH` by passing an unresolvable node path.

## Second-pass review

**Reviewer:** echo-pipeline-strategy (Pipeline Strategy session, an independent adversarial read-only reader). CONCUR on staged tree `776fdfc8e88ea87bc1b16e74586b0a716f86ef7a`, 2026-11-28 11:57 PT. execute-units passed 80 of 80 on that tree.

1. **No new read.** `PATH` only changes which binary a name resolves to. What may be read stays with the profile, via the unchanged `nodeInstallReadAllows` derived from the same `process.execPath`. The prepended directory is that root's bin, and no caller passes `PATH` in `extra`.
2. **Callers.** The canary and the executor test run now find node and npm in the re-allowed install. depsCache's non-sandboxed install now uses the running install's npm, which matches the cache key's ABI stamp.
3. **Fail-closed edge (N1, not blocking, follow-up).** If the running node is a real binary inside a fenced region, `confinedNodeBinDir` would prefer a node the profile still denies. The canary then fails closed; nothing is opened. This does not arise on the Studio. Hardening for later: prepend only when the root is re-allowed, with a fenced-case test.
4. **Canary must-fail probes are not weakened.** They are judged by effects that trusted code observes, never by which node ran.

**Main-merge re-read (2026-11-28):** echo-pipeline-strategy re-read the merge of main after the first head failed Local Verify on an unrelated timing assertion in codex-cli-provider-execjson. CONCUR at staged tree `44ea78e3b1757457233f93b1c748cb3337c817f4`: the fix is line-for-line unchanged from the concurred head `e36b3791`.

**Second main-merge re-read (2026-11-28 16:25):** an independent reviewer subagent (claude-sonnet-5-5, no author context) re-read the merge of main 707804840f, which includes the #4064 job-launch-lifecycle repair. CONCUR at staged tree `b080ded8656d0420cbbea3237529aeb11333588a`. executePolicy.ts and execute-units.test.ts are byte-identical to the reviewed `1347d3fb`, and main did not touch either file.
**Reviewer:** claude-sonnet-5-5 independent subagent (no author context), CONCUR at staged tree b080ded8656d0420cbbea3237529aeb11333588a

