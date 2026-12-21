/**
 * Spawn-path credentials (15 Dec 2026): the explicit opt-in for tests/vitest-setup.ts. SessionManager, the
 * interactive pool and both headless transports send each `tmux new-session` through a private file
 * (src/core/tmuxPrivateLaunch.ts). A test file listed here fakes node:child_process, reaches one of those callers and
 * reads the `new-session` argv from its fake, so for these files alone the command stays in argv. Every other test file, including any whose fake passes calls to the real child_process,
 * gets the private file.
 *
 * Rule for an entry: the file's execFileSync fake must never hand a tmux call to the real child_process.
 * PLAIN entries never reach the real module at all. ROUTED entries do reach it, and each was read by hand: its fake
 * answers every call to the tmux path itself and passes only other commands on (or never passes any). A file whose fake
 * forwards tmux, or forwards everything it does not recognise, is never listed (tests/unit/tmux-private-launch.test.ts
 * checks two such files stay out, and that every entry exists, reads new-session and names one of the callers).
 */
const PLAIN = [
  'tests/unit/providers/adapters/openai-codex/agenticSessionHeadless-env.test.ts',
  'tests/e2e/june15-headless-spawn-reroute.test.ts',
  'tests/integration/agent-owned-memory-spawn.test.ts',
  'tests/integration/agy-topic-resume-spawn.test.ts',
  'tests/integration/codex-spawn-wall-placement.test.ts',
  'tests/integration/memory-privacy-peer-place-spawn.test.ts',
  'tests/integration/memory-privacy-spawn.test.ts',
  'tests/integration/resume-follows-account-spawn.test.ts',
  'tests/integration/session-build-context-respawn.test.ts',
  'tests/integration/session-lifecycle-reap-wiring.test.ts',
  'tests/integration/session-resume-flow.test.ts',
  'tests/integration/subscription-pin-sessions.test.ts',
  'tests/integration/subscription-relogin-helper-spawn.test.ts',
  'tests/integration/usage-wall-rescue-spawn.test.ts',
  'tests/unit/headless-spawn-reroute.test.ts',
  'tests/unit/interactive-session-pin.test.ts',
  'tests/unit/resume-follows-account-dead-pane.test.ts',
  'tests/unit/session-headless-continuity.test.ts',
  'tests/unit/session-manager-behavioral.test.ts',
  'tests/unit/session-manager-confined-reroute.test.ts',
  'tests/unit/session-manager-confined-spawn.test.ts',
  'tests/unit/session-manager-idle-veto-backoff.test.ts',
  'tests/unit/session-manager-job-confinement.test.ts',
  'tests/unit/session-manager-job-mode-launch.test.ts',
  'tests/unit/session-manager-pending-inject-wiring.test.ts',
  'tests/unit/session-manager-telemetry-env.test.ts',
  'tests/unit/session-manager-threadline-mcp-spawn.test.ts',
  'tests/unit/session-manager-triage-spawn.test.ts',
  'tests/unit/session-resume.test.ts',
  'tests/unit/session-spawn-gh-token.test.ts',
  'tests/unit/session-spawn-no-lifeline-secret.test.ts',
  'tests/unit/spawn-error-token-leak.test.ts',
  'tests/unit/spawn-resume-fallback.test.ts',
  'tests/unit/telegram-origin/session-manager-origin-lifecycle.test.ts',
  'tests/unit/work-evidence.test.ts',
  'tests/unit/zombie-kill-topic-binding.test.ts',
];

/** Read by hand: these reach the real child_process, but their execFileSync fake keeps every tmux call to itself. */
const ROUTED = [
  'tests/e2e/agy-wall-held-message-replay-lifecycle.test.ts',
  'tests/e2e/codex-spawn-wall-placement-alive.test.ts',
  'tests/e2e/threadline-mcp-http-alive.test.ts',
  'tests/integration/job-launch-history.test.ts',
  'tests/unit/job-launch-spawn.test.ts',
  'tests/unit/session-manager-terminate.test.ts',
  // Interactive pool: each spreads the real module but answers execFileSync with its own vi.fn, never forwarding.
  'tests/unit/providers/adapters/anthropic-interactive-pool/pool-lifecycle-hardening.test.ts',
  'tests/unit/providers/adapters/anthropic-interactive-pool/pool-model-flag.test.ts',
  'tests/unit/sec172-pool-judge-lockdown.test.ts',
  // Reaches the pool and the Anthropic headless transport through their adapter factories; same kind of fake.
  // It arrives with the API-key car, which lands before this list line.
  'tests/unit/metered-key-adapter-factories.test.ts',
];

export const TMUX_DIRECT_ARGV_FAKES: ReadonlySet<string> = new Set([...PLAIN, ...ROUTED]);
