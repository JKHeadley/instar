/**
 * The commit check for code defaults with no ladder row (docs/specs/gap-fix-ladder-truth.md
 * section 2.3). Fixtures are the nineteen read sites with code that the spec cites (the eight
 * the inventory found falsely live, except meetingTranscript, which has no reader, and the
 * twelve unladdered gap fixes), each as it reads today.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { judgeFile, loadContext } from '../../scripts/lint-unladdered-code-default.mjs';

const ROOT = path.resolve(__dirname, '../..');
const ctx = loadContext((f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8'));
const HEAD = `import type { InstarConfig } from '../core/types.js';\n`;

/** ctx without the rows that cover `id`, so the read is unaccounted. */
function without(id: string) {
  const covered = new Map([...ctx.covered].filter(([, v]) => v !== id));
  return { ...ctx, covered, ids: new Set([...ctx.ids].filter(x => x !== id)) };
}
function judge(body: string, c = ctx) {
  const text = HEAD + body;
  const added = new Set(text.split('\n').map((_, i) => i + 1));
  return judgeFile('src/fixture.ts', text, added, c);
}

type Expect = 'block' | 'advise';
const FIXTURES: Array<[string, Expect, string]> = [
  ['contextBudget.deltaHook', 'block', `export function f(options: any) { return options.liveConfig?.get?.<boolean>('contextBudget.deltaHook.enabled', false) === true; }`],
  ['contextBudget.backfill', 'block', `export function f(liveConfig: any) { return liveConfig.get<boolean>('contextBudget.backfill.enabled', false) === true; }`],
  ['mobilePairing.native.attachmentBrowse', 'block', `export function f(config: InstarConfig) { return config.mobilePairing?.native?.attachmentBrowse?.enabled === true; }`],
  ['multiMachine.jobDefinitionSync', 'block', `export function f(ctx: any, m: unknown) { return ctx.config.multiMachine?.jobDefinitionSync?.enabled\n    && m; }`],
  ['local-verify-borrowed-unit-slices', 'advise', `export function f(r: { enabled?: boolean }) { if (r.enabled !== true) return null; return r; }`],
  ['agentLinks', 'block', `export function f(options: any) { return options.liveConfig.get<unknown>('agentLinks.enabled', false) === true; }`],
  ['projectMomentum', 'block', `export function f(liveConfig: any) { return liveConfig.get<boolean>('projectMomentum.enabled', false); }`],
  ['commitments.checkInReminder', 'advise', `export function f(cfg: any) { return cfg?.dryRun !== false; }`],
  ['monitoring.codexWedgeRecovery', 'block', `export function f(config: InstarConfig) { return config.monitoring?.codexWedgeRecovery?.enabled === true; }`],
  ['monitoring.speakerElection.ownerLiveness', 'block', `export function f(config: InstarConfig) { const c = (config as Record<string, any>).monitoring?.speakerElection?.ownerLiveness; return c?.enabled === true && c?.dryRun === false; }`],
  ['security.ownerApprovedActions', 'block', `export function f(ctx: any) { return ctx.config.security?.ownerApprovedActions?.enabled === true; }`],
  ['security.dashboardScopedToken', 'block', `export class A { config!: InstarConfig; f() { return (this.config as { security?: { dashboardScopedToken?: { enabled?: boolean } } }).security?.dashboardScopedToken?.enabled === true; } }`],
  ['threadline.refuseDowngrade', 'advise', `export function f(live: any, block: any) { return (live.dryRun ?? block?.dryRun) !== false; }`],
  ['remediator', 'block', `export function f(config: InstarConfig) { return (config as { remediator?: { enabled?: boolean } }).remediator?.enabled === true; }`],
  ['storage.retention.tokenLedger', 'advise', `export function f(opts: { retention?: { enabled?: boolean } }) { return opts.retention?.enabled === true; }`],
  ['monitoring.a2aRedelivery', 'advise', `export const DEFAULT_A2A_REDELIVERY_CONFIG = { enabled: false, sweepIntervalMs: 900000 };`],
  ['multiMachine.leaseSelfHeal.skewImmuneLiveness', 'block', `export function f(config: InstarConfig) { return resolveDevAgentGate(config.multiMachine?.leaseSelfHeal?.skewImmuneLiveness?.enabled, config); }`],
  ['monitoring.idleKillVetoBackoff', 'block', `export function f(config: InstarConfig) { const cfg = config.monitoring?.idleKillVetoBackoff; return resolveDevAgentGate(cfg?.enabled, config); }`],
  ['intelligence.spawnCap.interactivePriority', 'block', `export function f(config: InstarConfig) { const _ipCfg = config.intelligence?.spawnCap?.interactivePriority; return resolveDevAgentGate(_ipCfg?.enabled, config); }`],
];

describe('the nineteen cited read sites', () => {
  it('there are nineteen, one per entry, and every entry is on the shipped ladder', () => {
    expect(FIXTURES).toHaveLength(19);
    expect(new Set(FIXTURES.map(f => f[0])).size).toBe(19);
    for (const [id] of FIXTURES) expect(ctx.ids.has(id), id).toBe(true);
  });
  for (const [id, expectation, body] of FIXTURES) {
    it(`${id}: ${expectation === 'block' ? 'blocks' : 'advises'} when unaccounted, and passes when accounted`, () => {
      const bare = judge(body, without(id));
      if (expectation === 'block') expect(bare.blocks.length, JSON.stringify(bare)).toBeGreaterThan(0);
      else { expect(bare.blocks).toEqual([]); expect(bare.advisories.length).toBeGreaterThan(0); }
      // Accounted: by its row (resolved reads) or by naming its entry (unresolved reads).
      const covered = expectation === 'block' ? judge(body) : judge(`// ladder: ${id}\n${body}`);
      expect(covered.blocks, JSON.stringify(covered)).toEqual([]);
      if (expectation === 'advise') expect(covered.advisories).toEqual([]);
    });
  }
});

describe('accounts and scope', () => {
  const read = `export function f(config: InstarConfig) { return config.monitoring?.brandNewThing?.enabled === true; }`;
  it('a covering ladder comment or an exempt reason accounts for a read, and is printed', () => {
    expect(judge(read).blocks).toHaveLength(1);
    const exempt = judge(`// ladder-exempt: test double for the lint\n${read}`);
    expect(exempt.blocks).toEqual([]);
    expect(exempt.exemptions[0]).toContain('test double for the lint');
  });
  it('an empty exempt reason, a missing entry, or an entry that does not cover the path all block', () => {
    expect(judge(`// ladder-exempt:\n${read}`).blocks[0]).toContain('needs a reason');
    expect(judge(`// ladder: no.such.entry\n${read}`).blocks[0]).toContain('names no ladder entry');
    expect(judge(`// ladder: remediator\n${read}`).blocks[0]).toContain('does not cover');
  });
  it('only added lines are judged', () => {
    const text = HEAD + read;
    expect(judgeFile('src/fixture.ts', text, new Set<number>(), ctx).blocks).toEqual([]);
  });
  it('a dev-gated path or a key ConfigDefaults sets is the ratchet\'s, not this check\'s', () => {
    const gatedPath = [...ctx.gated][0] as string;
    const [top, ...rest] = gatedPath.split('.');
    const chain = [top, ...rest].map((s, i) => (i === 0 ? s : `?.${s}`)).join('');
    expect(judge(`export function f(config: InstarConfig) { return config.${chain}?.enabled === true; }`).blocks).toEqual([]);
  });
  it('a row added in the same change counts', () => {
    const c = loadContext((f: string) => {
      const t = fs.readFileSync(path.join(ROOT, f), 'utf8');
      if (f !== 'src/data/feature-ladders.json') return t;
      const reg = JSON.parse(t);
      reg.entries.push({ id: 'monitoring.brandNewThing', flag: { path: 'monitoring.brandNewThing' } });
      return JSON.stringify(reg);
    });
    expect(judge(read, c).blocks).toEqual([]);
  });
});
