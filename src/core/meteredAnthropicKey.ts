/**
 * The paid Anthropic API key never reaches a process instar starts by inheritance (no paid API use).
 *
 * tmux gives every new session the tmux server's GLOBAL environment, which holds whatever the shell
 * that first started that server had: on 15 Dec 2026 one machine's tmux carried a whole development
 * .env, so the agent server and a Claude sign-in session it started both inherited a paid key. A
 * value set with `-e` overrides the inherited one, so every launch and spawn that does not set the
 * key from config passes these flags. The only opt-in is a key stored in the agent's own config,
 * which the session spawns pass explicitly. The server still checks whether a key is present in its
 * environment (server.ts, meteredKeyPresent, a signal for the internal-call login choice), but never
 * passes an inherited key to a child.
 */
import { OAUTH_KEY_PREFIX } from './claudeChildAuth.js';

export const METERED_ANTHROPIC_KEY = 'ANTHROPIC_API_KEY';

/**
 * A subscription token read from the environment, or undefined. Only a value with the subscription-token
 * prefix counts: a paid key put in CLAUDE_CODE_OAUTH_TOKEN by mistake is not one, so it is never passed
 * on (the spawns treat any credential without that prefix as a paid key).
 */
export function ambientOauthToken(value: string | undefined): string | undefined {
  return typeof value === 'string' && value.startsWith(OAUTH_KEY_PREFIX) ? value : undefined;
}

/** tmux `new-session` flags that blank the inherited paid key for the new session. */
export function meteredKeyTmuxArgs(): string[] {
  return ['-e', `${METERED_ANTHROPIC_KEY}=`];
}
