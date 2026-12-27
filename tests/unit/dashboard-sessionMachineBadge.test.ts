/**
 * Smoke tests for cross-machine session visibility in the dashboard sessions
 * list (operator requirement, 2026-06-05 topic 13481: "all sessions should
 * show on the dashboard and should state which machine the session is on").
 * Inspects the HTML/JS at rest (no browser): the pool poll, the machine badge,
 * remote-row namespacing, and the remote-row interaction guards.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTML = fs.readFileSync(path.resolve(__dirname, '../../dashboard/index.html'), 'utf-8');

describe('dashboard: sessions list — machine badges + pool-wide visibility', () => {
  it('polls the pool-wide sessions view', () => {
    expect(HTML).toContain('function startPoolSessionsPolling()');
    expect(HTML).toContain(`fetch('/sessions?scope=pool'`);
  });

  it('starts the pool poll on EVERY auth-success path (PIN login, stored-token auto-login, a linked computer)', () => {
    // The one opening every path goes through, and the three that call it.
    const opening = HTML.slice(HTML.indexOf('function openDashboard() {')).split('\n    }\n')[0];
    expect(opening).toContain('startPoolSessionsPolling();');
    expect(HTML.split('startPoolSessionsPolling();').length - 1).toBe(1);
    expect(HTML.split(/(?<!function )openDashboard\(\)/).length - 1).toBe(3);
  });

  it('keeps remote sessions separate from the WebSocket-replaced local array', () => {
    expect(HTML).toContain('let remoteSessions = []');
    // The remote merge also status-filters to LIVE sessions (running/starting) —
    // see dashboard-poolTileStatusFilter.test.ts for the dedicated assertions.
    expect(HTML).toMatch(/remoteSessions = \(j\.sessions \|\| \[\]\)\.filter\(s => s\.remote === true && /);
  });

  it('renders a machine badge stating where the session runs (XSS-escaped)', () => {
    expect(HTML).toContain('class="machine-badge"');
    expect(HTML).toContain('escapeHtml(verifiedDashboardName(session.machineNickname, session.machineId)');
    expect(HTML).toContain('.machine-badge {'); // the style exists
  });

  it('local rows inherit this machine\'s nickname from the pool response', () => {
    expect(HTML).toContain('selfMachineNickname');
    expect(HTML).toMatch(/j\.pool && j\.pool\.selfMachineNickname/);
  });

  it('namespaces remote rows by machine so tmux names never collide across machines', () => {
    expect(HTML).toContain('function sessionRowKey(s)');
    expect(HTML).toMatch(/remote:\$\{s\.machineId \|\| '\?'\}:\$\{s\.tmuxSession\}/);
  });

  it('remote rows are CLICKABLE → stream from the owning machine (Pool Dashboard Streaming §2.2); close button renders too', () => {
    // Phase 3: remote tiles now get an onclick → selectSession (the same handler
    // as local rows); the tooltip invites streaming instead of redirecting away.
    expect(HTML).toContain('el.onclick = () => selectSession(session.tmuxSession, session);');
    expect(HTML).toMatch(/session\.remote[\s\S]{0,200}click to stream it here/);
    // REMOTE-SESSION-CLOSE-SPEC §2.2: the × is no longer gated off for remote
    // sessions — it renders with the relay args (pinned in detail by
    // dashboard-remoteClose.test.ts).
    expect(HTML).not.toMatch(/\$\{session\.remote \? '' : `<button class="session-close-btn"/);
    expect(HTML).toMatch(/<button class="session-close-btn"[^>]*data-tmux=/);
  });

  it('a remote subscribe carries the session machineId so the server relays it (§2.2)', () => {
    expect(HTML).toContain("type: 'subscribe', session: tmuxSession, ...(activeMachineId ? { machineId: activeMachineId }");
  });

  it('the active-terminal highlight never matches a remote row', () => {
    expect(HTML).toContain('const isActive = !session.remote && session.tmuxSession === activeSession;');
  });
});
