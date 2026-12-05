/**
 * D25 (round 7): an agy child's environment is an ALLOWLIST, never a delete-list.
 *
 * tmux merges a new pane's environment from the tmux SERVER's global environment,
 * so clearing known names (GEMINI_API_KEY…) still lets a metered key stored under
 * any other name reach agy. Every agy pane (interactive topic sessions AND tmux job
 * runs) therefore execs agy through `/usr/bin/env -i`, carrying over from the pane
 * ONLY: PATH, HOME, USER, LOGNAME, SHELL, LANG, LC_*, TERM, TMPDIR, TZ, the INSTAR_*
 * session variables, and AGY_CLI_DISABLE_AUTO_UPDATE.
 *
 * The list itself is policy.ts's (`AGY_ENV_ALLOWLIST` + `AGY_ENV_ALLOWED_PREFIXES`,
 * Helper C) — one source of truth, shared with buildAgyEnv.
 *
 * The filtering happens at RUN time in the pane's shell (the pane's own environment
 * is what tmux gives it), with names validated before use and every value carried as
 * one "NAME=value" positional parameter — values are never re-parsed by the shell.
 */

import { AGY_ENV_ALLOWED_PREFIXES, AGY_ENV_ALLOWLIST, AGY_FORBIDDEN_ENV_VARS } from '../policy.js';

const ENV_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export interface AgyEnvAllowlist {
  names: readonly string[];
  prefixes: readonly string[];
}

/**
 * Which kind of agy run the environment is for (D74): sessions and jobs ('work') keep
 * the INSTAR_* session variables (Claude/Codex parity); review, canary and probe runs
 * ('review') get NONE of them — a review child never sees the agent's auth token.
 */
export type AgyEnvPurpose = 'work' | 'review';

/** The allowlist (exact names, name prefixes) from policy.ts, validated, for `purpose`. */
export function agyEnvAllowlist(purpose: AgyEnvPurpose = 'work'): AgyEnvAllowlist {
  const noInstar = (n: string) => purpose === 'work' || !n.startsWith('INSTAR_');
  const names = AGY_ENV_ALLOWLIST.filter((n) => ENV_NAME_RE.test(n) && !AGY_FORBIDDEN_ENV_VARS.includes(n) && noInstar(n));
  // Review drops any prefix that could match an INSTAR* name, either way round:
  // 'INSTAR_X' (narrower) and 'I' / 'INS' (broader, would match INSTAR_AUTH_TOKEN).
  const overlapsInstar = (p: string) => p.startsWith('INSTAR') || 'INSTAR'.startsWith(p);
  const prefixes = AGY_ENV_ALLOWED_PREFIXES.filter((p) => ENV_NAME_RE.test(p) && (purpose === 'work' || !overlapsInstar(p)));
  // agy cannot run correctly without these, whatever the list says.
  for (const req of ['PATH', 'HOME', 'AGY_CLI_DISABLE_AUTO_UPDATE']) if (!names.includes(req)) names.push(req);
  return { names, prefixes };
}

/** True when a name is carried into an agy child under `allow`. */
export function agyEnvNameAllowed(name: string, allow: AgyEnvAllowlist = agyEnvAllowlist()): boolean {
  return ENV_NAME_RE.test(name) && !AGY_FORBIDDEN_ENV_VARS.includes(name)
    && (allow.names.includes(name) || allow.prefixes.some((p) => name.startsWith(p)));
}

/** Node-side filter with the same rule (for spawn()-based paths and tests). */
export function filterAgyEnv(env: NodeJS.ProcessEnv, allow: AgyEnvAllowlist = agyEnvAllowlist()): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(env)) if (typeof v === 'string' && agyEnvNameAllowed(k, allow)) out[k] = v;
  return out;
}

function sq(v: string): string {
  return `'${v.replace(/'/g, `'\\''`)}'`;
}

/**
 * A POSIX sh fragment that PREPENDS "NAME=value" to "$@" for every allowlisted
 * variable set in the current environment. Follow it with `/usr/bin/env -i "$@"`
 * where "$@" already holds `bin args…` (bin must contain no '=').
 */
export function agyEnvPrependScript(allow: AgyEnvAllowlist = agyEnvAllowlist()): string {
  const prefixSed = allow.prefixes.map((p) => `-e ${sq(`s/^\\(${p}[A-Za-z0-9_]*\\)=.*/\\1/p`)}`).join(' ');
  const dynamicNames = allow.prefixes.length > 0 ? ` $(/usr/bin/env | sed -n ${prefixSed} | sort -u)` : '';
  return [
    `for __n in ${allow.names.join(' ')}${dynamicNames}; do`,
    'case "$__n" in *[!A-Za-z0-9_]*|""|[0-9]*) continue;; esac;',
    'eval "__s=\\${$__n+x}";',
    'if [ -n "$__s" ]; then eval "__v=\\$$__n"; set -- "$__n=$__v" "$@"; fi;',
    'done;',
  ].join(' ');
}

/** One sh line: exec `bin args…` with only the allowlisted environment (interactive panes). */
export function agyIsolatedExecLine(bin: string, args: readonly string[], allow: AgyEnvAllowlist = agyEnvAllowlist()): string {
  if (bin.includes('=')) throw new Error('refused: the agy binary path contains "=" (env -i would read it as a variable)');
  return `set -- ${[bin, ...args].map(sq).join(' ')}; ${agyEnvPrependScript(allow)} exec /usr/bin/env -i "$@"`;
}
