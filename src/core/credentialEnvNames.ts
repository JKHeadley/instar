/**
 * Credential-shaped environment variable names (docs/specs/feedback-triage-and-execution.md §4,
 * `omitAuthEnv`). Shared by SessionManager's confined spawn and the feedback executor's confined
 * commands: a confined process never inherits one of these.
 */
/** Environment variable names a confined process must never inherit (credentials and the agent's own authority). */
export const CREDENTIAL_ENV_EXACT = new Set([
  'INSTAR_AUTH_TOKEN', 'INSTAR_ORIGIN_TOKEN', 'INSTAR_BIND_TOKEN', 'INSTAR_FENCING_TOKEN', 'GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN',
  'ANTHROPIC_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN', 'OPENAI_API_KEY', 'XAI_API_KEY', 'GROK_DEPLOYMENT_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY',
  'NPM_TOKEN', 'NODE_AUTH_TOKEN', 'SSH_AUTH_SOCK', 'DATABASE_URL', 'DIRECT_DATABASE_URL', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN',
  'BW_SESSION', 'FEEDBACK_INBOX_BLOB_TOKEN', 'VERCEL_TOKEN', 'CLOUDFLARE_API_TOKEN',
  // Threadline MCP over local HTTP (docs/specs/threadline-mcp-local-http.md D2).
  'INSTAR_LOCAL_MCP_SECRET',
]);
export const CREDENTIAL_ENV_PATTERN = /(TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|API_KEY|PRIVATE_KEY|ACCESS_KEY|AUTH)/i;


/** True for an env var name a confined spawn must drop. */
export function isCredentialEnvName(name: string): boolean {
  return CREDENTIAL_ENV_EXACT.has(name) || CREDENTIAL_ENV_PATTERN.test(name);
}

/**
 * Paid keys of other providers that no session, resume or helper inherits (no paid API use). tmux gives a
 * new session its server's global environment, so each start sets them empty. One list: a next key is added
 * here only. A key the owner chooses for an engine lives in that engine's own settings or sign-in file and
 * is not touched. geminiSpawn.ts names the same keys itself; gemini-cli-adapter.test.ts keeps both equal.
 */
export const PAID_SESSION_KEYS = ['XAI_API_KEY', 'GROK_DEPLOYMENT_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'OPENROUTER_API_KEY'] as const;

/** tmux `new-session` flags that set those keys empty for the new session. */
export function paidSessionKeyTmuxArgs(): string[] {
  return PAID_SESSION_KEYS.flatMap((key) => ['-e', `${key}=`]);
}

/** The same as entries of a child environment. */
export function paidSessionKeyBlanks(): Record<string, string> {
  return Object.fromEntries(PAID_SESSION_KEYS.map((key) => [key, '']));
}

/**
 * CLI arguments a confined Claude Code session runs with INSTEAD of `--dangerously-skip-permissions`:
 * `dontAsk` refuses every tool use the settings do not allow (an allowlist — in bypass mode only
 * deny rules apply, and a write to a path created after spawn slipped through; the live canary
 * caught it), and only file and shell tools exist (no web, no MCP, no sub-agents).
 *
 * `--no-chrome` keeps the Claude in Chrome integration off. With the extension installed on the
 * machine, Claude Code 2.1.303 opens an interactive offer at startup ("Yes, use my browser / No,
 * keep browser tools off") even though the config home has `claudeInChromeDefaultEnabled: false`.
 * On 2026-10-25 that offer appeared half a second after the trust dialog was answered; the startup
 * state machine answers each dialog once, its Enter did not take, and the canary session ended
 * with no report. A confined session must never reach a browser anyway (no MCP, no web), so the
 * offer is removed at the source rather than answered.
 */
export const CLAUDE_CONFINED_PERMISSION_ARGS = ['--permission-mode', 'dontAsk', '--tools', 'Bash,Read,Edit,Write,Glob,Grep,TodoWrite', '--no-chrome'] as const;
