/**
 * The floor gate's three GitHub settings reads must hand their failure reason to the gate.
 * The production seams used to return null on a failed `gh api` call, so a settings-unreadable
 * hold on the local floor could never say which read failed or why (Studio hold
 * 09:02:06-09:03:33 PT on 2026-12-11; 19 such holds since 7 Dec, none with a reason).
 */
import { describe, expect, it } from 'vitest';
import { buildFloorGateGitHubSeams, type GhRunner } from '../../../src/localVerify/reconcilerSeams.js';
import { GitHubReadJournal, journaledGhRunner } from '../../../src/monitoring/githubReadJournal.js';
import { FloorGate } from '../../../src/localVerify/floorGate.js';

const REPO = 'JKHeadley/instar';
const RULES = JSON.stringify([[{ type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'instar/local-verify' }] } }]]);
const BRANCH = JSON.stringify({ name: 'main', protected: true, protection: { required_status_checks: { contexts: [] } } });
const RULESET = JSON.stringify({ current_user_can_bypass: 'never' });

type Answer = { ok: true; stdout: string } | { ok: false; status: number | null; stderr: string; timedOut?: true };
function fakeGh(answers: { rules?: Answer; branch?: Answer; bypass?: Answer }): GhRunner {
  return async (args) => {
    const path = args[1] ?? '';
    if (path.includes('/rules/branches/')) return answers.rules ?? { ok: true, stdout: RULES };
    if (path.includes('/rulesets/')) return answers.bypass ?? { ok: true, stdout: RULESET };
    return answers.branch ?? { ok: true, stdout: BRANCH };
  };
}

function gateWith(gh: GhRunner) {
  const audits: Array<Record<string, unknown>> = [];
  const g = new FloorGate({ repo: REPO, configFloor: () => 'local', watcherRepo: () => REPO }, {
    ...buildFloorGateGitHubSeams(REPO, gh),
    now: () => 0,
    audit: (row) => { audits.push(row as Record<string, unknown>); },
  });
  return { g, audits };
}

describe('buildFloorGateGitHubSeams — a failed settings read carries its reason to the floor gate', () => {
  it('all reads healthy: effective, no reasons', async () => {
    const { g } = gateWith(fakeGh({}));
    await g.refresh();
    expect(g.state()).toBe('effective');
    expect(g.status().readErrors).toEqual({});
  });

  it('the 11 Dec shape: gh fails with a TLS handshake timeout; the hold names the read and the reason', async () => {
    const tls = { ok: false as const, status: null, stderr: 'Post "https://api.github.com/...": net/http: TLS handshake timeout\n' };
    const { g, audits } = gateWith(fakeGh({ rules: tls, branch: { ok: false, status: null, stderr: 'unexpected EOF' }, bypass: tls }));
    await g.refresh();
    expect(g.state()).toBe('settings-unreadable');
    expect(g.status().readErrors).toEqual({
      rules: 'Post "https://api.github.com/...": net/http: TLS handshake timeout',
      branch: 'unexpected EOF',
      bypass: 'Post "https://api.github.com/...": net/http: TLS handshake timeout',
    });
    expect(audits.find((a) => a.event === 'floor-settings')).toHaveProperty('readErrors');
  });

  it('an HTTP failure with no stderr names the status; an unparseable body says so; the value is still unreadable', async () => {
    const { g } = gateWith(fakeGh({ bypass: { ok: false, status: 502, stderr: '' }, branch: { ok: true, stdout: 'not json' } }));
    await g.refresh();
    expect(g.state()).toBe('settings-unreadable');
    expect(g.settingsReadable()).toBe(false);
    expect(g.status().readErrors).toEqual({ bypass: 'HTTP 502', branch: 'unparseable response' });
  });

  it('a ruleset answer with no bypass value is unreadable with a reason, exactly as before apart from the reason', async () => {
    const { g } = gateWith(fakeGh({ bypass: { ok: true, stdout: JSON.stringify({}) } }));
    await g.refresh();
    expect(g.state()).toBe('settings-unreadable');
    expect(g.status().settings?.bypass).toBeNull();
    expect(g.status().readErrors).toEqual({ bypass: 'response has no current_user_can_bypass value' });
  });
});

describe('buildFloorGateGitHubSeams: only a transport failure is read once more (18 Dec)', () => {
  // Through the PRODUCTION wrapper: the journal runner must hand the re-read's time limit to the runner (Scaling 58dc4224).
  function run(answers: Record<'rules' | 'branch' | 'bypass', Answer[]>) {
    const seen: Array<{ path: string; timeoutMs?: number }> = [];
    const inner = async (args: string[], opts?: { timeoutMs?: number }) => {
      const path = args[1] ?? '';
      seen.push({ path, ...(opts?.timeoutMs !== undefined ? { timeoutMs: opts.timeoutMs } : {}) });
      const k = path.includes('/rules/branches/') ? 'rules' : path.includes('/rulesets/') ? 'bypass' : 'branch';
      return answers[k].shift() ?? { ok: true as const, stdout: k === 'rules' ? RULES : k === 'bypass' ? RULESET : BRANCH };
    };
    const gh: GhRunner = journaledGhRunner(inner as GhRunner, new GitHubReadJournal('local-verify', { now: () => 0, audit: () => {} }), () => 0);
    let t = 0; // the pause advances the clock, as a real one would (Scaling 0d26f98c)
    const g = new FloorGate({ repo: REPO, configFloor: () => 'local', watcherRepo: () => REPO }, {
      ...buildFloorGateGitHubSeams(REPO, gh), now: () => t, sleep: async (ms: number) => { t += ms; }, random: () => 0, audit: () => {},
    });
    return { g, seen };
  }

  it('a TLS handshake timeout or a cut connection with no HTTP answer is re-read, and its time limit reaches the runner through the journal', async () => {
    const { g, seen } = run({
      rules: [{ ok: false, status: null, stderr: 'Get "https://api.github.com/...": net/http: TLS handshake timeout' }],
      branch: [{ ok: false, status: null, stderr: 'unexpected EOF' }],
      bypass: [],
    });
    await g.refresh();
    expect(seen.filter((s) => s.path.includes('/rules/branches/')).map((s) => s.timeoutMs)).toEqual([undefined, 29_800]);
    expect(seen.filter((s) => s.path.endsWith('/branches/main')).map((s) => s.timeoutMs)).toEqual([undefined, 29_800]);
    expect(seen.filter((s) => s.path.includes('/rulesets/'))).toHaveLength(1);
    expect(g.state()).toBe('effective');
  });

  it('never re-read: an HTTP answer (even on a killed call), an HTTP 502, or a timeout that is not a transport one', async () => {
    const { g, seen } = run({
      rules: [{ ok: false, status: 403, stderr: 'HTTP 403: Resource not accessible (killed)', timedOut: true } as Answer],
      branch: [{ ok: false, status: null, stderr: 'error getting credentials: credential helper timeout' }],
      bypass: [{ ok: false, status: 502, stderr: 'HTTP 502: Bad Gateway' }],
    });
    await g.refresh();
    expect(seen).toHaveLength(3);
    expect(g.state()).toBe('settings-unreadable');
    expect(Object.keys(g.status().readErrors).sort()).toEqual(['branch', 'bypass', 'rules']);
  });
});
