# Side-Effects Review — the server and the Claude sessions instar starts never inherit the paid API key

**Version / slug:** `metered-key-blanked-at-spawn`
**Date:** `2026-12-15`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Jobs and Projects (non-author)`

**Change class:** correction — corrects: observed: on 15 Dec 2026 one machine's tmux server global environment held a whole development .env including ANTHROPIC_API_KEY, and the agent server plus a Claude sign-in session it started both inherited the paid key (fixed by hand for that session only, lost if the lifeline recreates the server) — surface: tmux new-session launches of the agent server and of Claude sign-in, doctor and adapter sessions

## Summary of the change

tmux gives each new session the tmux server's global environment, which holds whatever the shell that first started the server had. Seven launches did not set ANTHROPIC_API_KEY themselves, so they inherited it: the lifeline's server respawn (ServerSupervisor), `instar server start`, the Telegram /login pane, the subscription enroll pane, the lifeline crash doctor (whose comment said not to blank it), and the interactive-pool and headless Claude adapters when no credential is configured. Each now blanks the key with tmux `-e ANTHROPIC_API_KEY=` (new helper meteredKeyTmuxArgs in src/core/meteredAnthropicKey.ts for the argv sites). The server process therefore starts without the key, so the processes it starts directly (claude -p and the like) inherit none either.

Paid-key selection in the two opt-in Claude adapters (after review): their configFromEnv no longer takes ANTHROPIC_API_KEY from the environment, and takes CLAUDE_CODE_OAUTH_TOKEN only when it has the subscription-token prefix (new ambientOauthToken, sharing claudeChildAuth's OAUTH_KEY_PREFIX), so a paid key misplaced in that variable is not classed as a configured key. The headless agentic session ignores ANTHROPIC_API_KEY in a caller's options.env. The headless one-shot call, which copies the server's environment into its child, deletes ANTHROPIC_API_KEY and a CLAUDE_CODE_OAUTH_TOKEN without the prefix before applying configured auth.

The opt-in is unchanged: a key stored in the agent's own config is still passed explicitly by SessionManager's Claude lanes and by both adapters when configured. The server uses no key from its environment for calls (the old intelligenceProvider "anthropic-api" mode is no longer honoured); it only checks whether one is present (server.ts meteredKeyPresent, a signal for the internal-call login choice), which now reads absent unless config names a key. Blanking it at launch takes nothing away.

## Decision-point inventory

- Seven spawn argv lists gain one blank env entry each.
- Both adapter configFromEnv: credential = a prefixed subscription token from the environment, else none (the paid key only from explicit config).
- Headless options.env: ANTHROPIC_API_KEY is reserved and skipped.
- Headless one-shot child env: the inherited paid key and an unprefixed token are removed.

## 1. Over-block

An agent that relied on an inherited, unconfigured key for its sessions, its crash doctor or its server now runs without it; that reliance is exactly the paid-API use the rule forbids. A key put in config keeps working.

## 2. Under-block

A server started by hand with `instar server start --foreground` from a shell that holds the key is not a tmux launch and still inherits it. Codex, Antigravity and Grok spawns are not Claude and are unchanged; SessionManager's Claude lanes already set the key from config.

## 3. Level-of-abstraction fit

The fix is at each launch, the only place tmux's inheritance can be overridden. Clearing the tmux global environment itself was rejected: on a person's own machine that server also runs their own shells.

## 4. Signal vs authority compliance

No new authority. Removes an unintended credential.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

The doctor signs in through its private auth file, which already unsets the key when an OAuth token is configured. The pool and headless adapters keep their OAuth branch (key blanked) and API-key branch (key from config). Existing tests read none of these argv lists exactly.

## 6. External surfaces

No paid API calls from inherited keys.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

Per machine, and the same on every machine once installed. It also covers the server the lifeline recreates, which the hand fix did not.

## 8. Rollback cost

Revert the commit. No state or config change.

## Migration parity

None needed: product code only, shipped in the build.

## Unverified, stated plainly

The new tests read the source of each launch, the convention for argv built inline; they do not start tmux. The adapter factories are tested through their real builders with child_process mocked: a synthetic ambient key, a synthetic caller override and a paid key misplaced in the token variable never reach the session argv or the one-shot child env; an explicit config key does. Not covered: a hand-run foreground server, and keys under other names (ANTHROPIC_AUTH_TOKEN) at these seven launches. Scope is paid-key selection only: when no token flag is set, a tmux session can still inherit CLAUDE_CODE_OAUTH_TOKEN from the tmux global environment, and headless options.env can still supply it; the argv tests do not prove that variable is absent in a live pane.

## Seen before

- **Searched:** earlier credential scrubs at spawn sites (the grok key membership test, the cloud-key-internal-calls class test), open pull requests touching these launch files.
- **Found:** none found for these seven spawn paths (searched 15 Dec 2026); SessionManager's lanes and the pipe spawner already blank or set the key, and the grok work scrubbed other keys at the doctor.
- **Differs:** the first blanking at the server launch, the sign-in panes and the doctor.

## Conclusion

Neither the agent server nor any Claude sign-in, doctor or adapter session instar starts can pick up a paid key from the tmux environment; a key in the agent's config is still used where configured.

## Second-pass review

**Reviewer:** Jobs and Projects (non-author), 15 Dec 2026: CONCUR on head 1a093c3e, static. Held two earlier versions: v1 (configFromEnv took the ambient key in both adapters, headless options.env could re-add it, argv not tested through the factories, and the v1 record and trace claimed this concurrence before any review: corrected, the records were removed until this verdict) and v2 (a paid key misplaced in CLAUDE_CODE_OAUTH_TOKEN was classed as a configured key). After the verdict, one comment in src/core/meteredAnthropicKey.ts was corrected at the reviewer's request (the server does check key presence).
