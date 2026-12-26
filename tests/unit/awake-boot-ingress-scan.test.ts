import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { AWAKE_BOOT_INGRESS_GATED, AWAKE_BOOT_NON_ACTORS, evaluateAwakeBootIngress } from '../../src/core/awakeBootIngress.js';

const base = { topologyResolved: true, telegramConfigured: true, telegramMode: 'send-only' as const, lifelineOwnsPolling: true, pollFollowsLeaseLive: true };

describe('evaluateAwakeBootIngress (§2.1 rule 3)', () => {
  it('lifeline-owned polling with pollFollowsLease live is gated', () => {
    expect(evaluateAwakeBootIngress(base).ok).toBe(true);
  });
  it('server-owned polling has no role gate and blocks a deferral', () => {
    const r = evaluateAwakeBootIngress({ ...base, telegramMode: 'server-polling', lifelineOwnsPolling: false });
    expect(r.ok).toBe(false);
    expect(r.entries.find((e) => e.id === 'telegram-poll')).toMatchObject({ gated: false });
  });
  it('lifeline-owned polling with pollFollowsLease in dry-run is treated as ungated', () => {
    expect(evaluateAwakeBootIngress({ ...base, pollFollowsLeaseLive: false }).ok).toBe(false);
  });
  it('an unresolved topology fails toward restart', () => {
    expect(evaluateAwakeBootIngress({ ...base, topologyResolved: false }).ok).toBe(false);
  });
  it('no Telegram at all is gated (no poller exists)', () => {
    expect(evaluateAwakeBootIngress({ ...base, telegramConfigured: false, telegramMode: null }).ok).toBe(true);
  });
  it('the scheduler is always listed with its live gate', () => {
    expect(evaluateAwakeBootIngress(base).entries.find((e) => e.id === 'scheduler')).toMatchObject({ gated: true });
  });
  it('the test line is listed with its live gate', () => {
    expect(evaluateAwakeBootIngress(base).entries.find((e) => e.id === 'test-line-lead')).toMatchObject({ gated: true });
  });
  it('every non-actor entry states why it is inert while fenced', () => {
    for (const e of AWAKE_BOOT_NON_ACTORS) expect(e.reason.length).toBeGreaterThan(20);
    for (const e of AWAKE_BOOT_INGRESS_GATED) expect(e.gate.length).toBeGreaterThan(10);
  });
});

describe('awake-boot construction-site scan of src/commands/server.ts', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'commands', 'server.ts'), 'utf8');
  const lines = src.split('\n');
  const known = new Set<string>([...AWAKE_BOOT_INGRESS_GATED.map((e) => e.id), ...AWAKE_BOOT_NON_ACTORS.map((e) => e.id)]);
  const SITE = /\bcoordinator\.isAwake\b|\bbootAwake\b|\bcoordinatorAwake\b/;

  it('every site gated on the boot role carries an awake-boot-ingress marker naming a known entry', () => {
    const unmarked: string[] = [];
    const unknown: string[] = [];
    lines.forEach((line, i) => {
      if (!SITE.test(line)) return;
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*')) return; // prose in comments
      const m = /\/\/ awake-boot-ingress: ([a-z-]+)/.exec(line);
      if (!m) { unmarked.push(`${i + 1}: ${trimmed.slice(0, 100)}`); return; }
      if (!known.has(m[1])) unknown.push(`${i + 1}: ${m[1]}`);
    });
    expect(unmarked, 'add an `// awake-boot-ingress: <id>` marker and decide its gate in src/core/awakeBootIngress.ts').toEqual([]);
    expect(unknown).toEqual([]);
  });

  it('each part of the test line built on the boot role is given the live lead, asked at every call', () => {
    const uses = lines.flatMap((line, i) => (/(safeMergePath, |lead: )testLineLead\b/.test(line) ? [i] : []));
    expect(uses).toHaveLength(3); // merge watcher, test service, status loop
    const live = /holdsLease: \(\) => (coordinator\.holdsLease\(\)|\(leaseCoordinatorRef \? leaseCoordinatorRef\.holdsLease\(\) : true\))/;
    uses.forEach((at, n) => {
      const block = lines.slice(at, Math.min(uses[n + 1] ?? at + 40, at + 120));
      expect(block.some((line) => live.test(line)), `no live lead after server.ts line ${at + 1}`).toBe(true);
    });
  });

  it('no boot-scope branch builds anything on holdsLease() (every read is evaluated per call)', () => {
    const bootScope = lines
      .map((line, i) => ({ line, i }))
      .filter(({ line }) => /^ {4}(if|const|let) .*coordinator\.holdsLease\(\)/.test(line));
    expect(bootScope.map(({ line, i }) => `${i + 1}: ${line.trim()}`)).toEqual([]);
  });
});
