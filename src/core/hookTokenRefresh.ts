/**
 * One-shot token refresh for the built-in hooks that ask the agent server (CMT-3582).
 *
 * A session keeps the server token it was started with. After the token changes, the server
 * refuses that session's calls (401, or 403 "Invalid auth token"), and each hook below lets the
 * action through unchecked. This snippet, written into each of those hooks, reads the current
 * token once from the secret store and asks again. If the server still refuses, the hook keeps
 * its existing behaviour and records one line naming the session and the hook.
 *
 * Neither token is ever written anywhere: the line holds the time, the hook, the session name
 * and the HTTP status only. The snippet is plain JavaScript with no backticks and no "${", so it
 * is inserted unchanged into both raw and ordinary template literals.
 */
export const HOOK_TOKEN_REFRESH_JS = String.raw`
// Token refresh (CMT-3582): see src/core/hookTokenRefresh.ts in instar.
async function instarTokenRefused(res) {
  if (!res) return false;
  if (res.status === 401) return true;
  if (res.status !== 403) return false;
  try { const b = await res.clone().json(); return !!b && b.error === 'Invalid auth token'; } catch (e) { return false; }
}
async function instarCurrentToken(held) {
  try {
    const cp = await import('node:child_process');
    const dir = process.env.CLAUDE_PROJECT_DIR || '.';
    const result = cp.spawnSync(process.execPath, [dir + '/.instar/scripts/secret-get.mjs', 'authToken', '--pipe-fd3'],
      { cwd: dir, timeout: 1000, stdio: ['ignore', 'ignore', 'ignore', 'pipe'] });
    const t = result.status === 0 && !result.error ? String(result.output?.[3] ?? '').trim() : '';
    return t && t !== held ? t : '';
  } catch (e) { return ''; } // @silent-fallback-ok: no current token; the refusal is recorded by the caller
}
async function instarNoteTokenRefused(hook, status) {
  try {
    const fs = await import('node:fs');
    const dir = process.env.CLAUDE_PROJECT_DIR || '.';
    const file = dir + '/.instar/state/hook-token-refused.jsonl';
    const session = String(process.env.INSTAR_SESSION_NAME || process.env.INSTAR_SESSION_ID || 'unknown-session').replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, 80);
    let prior = '';
    try { if (fs.statSync(file).size > 262144) return; prior = fs.readFileSync(file, 'utf-8'); } catch (e) { prior = ''; }
    if (prior.indexOf('"hook":"' + hook + '","session":"' + session + '"') !== -1) return;
    fs.appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), hook: hook, session: session, status: status }) + '\n');
  } catch (e) { /* @silent-fallback-ok: the record is best effort; the hook's own outcome does not depend on it */ }
}
async function instarFetch(hook, held, call) {
  const res = await call(held);
  if (!(await instarTokenRefused(res))) return res;
  const current = await instarCurrentToken(held);
  if (current) {
    const again = await call(current);
    if (!(await instarTokenRefused(again))) return again;
    await instarNoteTokenRefused(hook, again.status);
    return again;
  }
  await instarNoteTokenRefused(hook, res.status);
  return res;
}
`;

/** Generated hooks on the tool path must not launch a secret reader on every call. */
export const HOOK_SESSION_TOKEN_JS = String.raw`
function instarSessionToken(saved) {
  for (const value of [process.env.INSTAR_AUTH_TOKEN, saved]) {
    if (typeof value === 'string' && value.trim() && value.trim() !== '[object Object]') return value.trim();
  }
  return '';
}
`;
