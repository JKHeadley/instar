import { HOOK_TOKEN_REFRESH_JS } from './hookTokenRefresh.js';

/**
 * The organization never rules check hook (docs/specs/org-never-actions.md §A–C), as file text for
 * migrateHooks. The wrapper costs a non-joined agent one file test; the script asks the server and
 * always decides within its own 9 s deadline (registered with a 12 s hook timeout).
 */
export const OrgPolicyGateHooks = {
  wrapper(): string {
    return `#!/bin/bash
# Organization never rules check (instar spec org-never-actions). Exits at once unless joined.
M="\${CLAUDE_PROJECT_DIR:-.}/.instar/org/membership.json"
[ -f "$M" ] && grep -Eq '"state": *"joined"' "$M" || exit 0
exec node "\${CLAUDE_PROJECT_DIR:-.}/.instar/hooks/instar/org-policy-gate.js"
`;
  },

  script(): string {
    return `#!/usr/bin/env node
${HOOK_TOKEN_REFRESH_JS}// Organization never rules check (instar spec org-never-actions). PreToolUse hook for Bash and MCP tools
// of an agent that joined an organization. Observe: a note, never "allow". Block: deny with the reason.
const started = Date.now();
const DEADLINE = started + 9000;
let data = '';
process.stdin.on('data', (c) => data += c);
process.stdin.on('end', async () => {
  const nodeFs = await import('node:fs');
  const dir = process.env.CLAUDE_PROJECT_DIR || '.';
  const out = (o) => { process.stdout.write(JSON.stringify({ hookSpecificOutput: Object.assign({ hookEventName: 'PreToolUse' }, o) }), () => process.exit(0)); };
  const note = (why) => { try { nodeFs.appendFileSync(dir + '/.instar/org/action-checks.jsonl', JSON.stringify({ at: new Date().toISOString(), outcome: 'hook-failed', reason: why }) + '\\n'); } catch { /* @silent-fallback-ok: recording the failure is best effort; the hook's decision does not depend on it */ } };
  // Never fail open in block mode (EXO 3.0): an unreadable config or input is a hold, and is recorded either way.
  let port = 4040; let auth = process.env.INSTAR_AUTH_TOKEN || ''; let block = false; let cfgOk = true;
  try {
    const cfg = JSON.parse(nodeFs.readFileSync(dir + '/.instar/config.json', 'utf-8'));
    port = cfg.port || 4040;
    if (!auth && typeof cfg.authToken === 'string') auth = cfg.authToken;
    const a = (cfg.orgPolicy && cfg.orgPolicy.actions) || {};
    block = a.mode === 'block' && a.blockingApproved === true;
  } catch { cfgOk = false; } // @silent-fallback-ok: an unreadable config is recorded below and asks the server; block mode holds
  let input = null;
  try { input = JSON.parse(data); } catch { input = null; } // @silent-fallback-ok: unreadable input is recorded and held in block mode just below
  if (!input) {
    note('hook input unreadable');
    // Block mode (or a mode we couldn't read) holds an action it can't read; observe adds a note.
    if (block || !cfgOk) return out({ permissionDecision: 'deny', permissionDecisionReason: "I couldn't read this action to check it against your organization's policy. Try again." });
    return out({ additionalContext: "Your organization's policy check couldn't read this action, so it was not checked." });
  }
  if (!cfgOk) note('config unreadable; asking the server on the default port');
  const ti = input.tool_input || {};
  const body = JSON.stringify({
    sessionId: input.session_id || '', toolName: input.tool_name || '', toolInput: ti,
    command: typeof ti.command === 'string' ? ti.command : undefined, cwd: input.cwd || dir,
    transcriptPath: input.transcript_path || '', deadlineMs: Math.max(0, DEADLINE - Date.now() - 300),
  });
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), Math.max(0, DEADLINE - Date.now()));
  let r = null;
  try {
    const res = await instarFetch('org-policy-gate', auth, (t) => fetch('http://127.0.0.1:' + port + '/org/check-action', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body, signal: ctl.signal }));
    if (res.ok) r = await res.json();
  } catch { r = null; }
  clearTimeout(timer);
  if (!r) {
    note('server did not answer');
    // Block mode, or a mode we couldn't read: hold rather than let it through (EXO 3.0 never fail open).
    if (block || !cfgOk) return out({ permissionDecision: 'deny', permissionDecisionReason: "I couldn't check this against your organization's policy right now. Try again in a moment." });
    return out({ additionalContext: "Your organization's policy check didn't answer for this action, so it was not checked." });
  }
  if (r.decision === 'deny') return out({ permissionDecision: 'deny', permissionDecisionReason: String(r.reason || 'Blocked by your organization policy.') });
  if (r.note) return out({ additionalContext: String(r.note) });
  process.exit(0);
});
`;
  },
};
