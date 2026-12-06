/**
 * The shared config-read scanner (docs/specs/gap-fix-ladder-truth.md section 2.1): forms, path
 * provenance, and what it refuses to call the agent's config.
 */
import { describe, expect, it } from 'vitest';
import { scanSource, literalKeyPaths, devGatedPaths, instarConfigKeys, stripSwitch } from '../../scripts/lib/config-read-scan.mjs';

const keys = new Set(['monitoring', 'security', 'threadline', 'remediator', 'contextBudget']);
const scan = (body: string, exact: string[] = []) => scanSource('x.ts', `import type { InstarConfig } from './types.js';\n${body}`, { topLevelKeys: keys, exactPaths: new Set(exact) }) as Array<{ key: string; form: string; path: string | null; expr: string }>;
const one = (body: string, exact: string[] = []) => {
  const r = scan(body, exact);
  expect(r.length).toBeGreaterThan(0);
  return r[0];
};

describe('forms', () => {
  const cfg = 'function f(config: InstarConfig) { return ';
  it.each([
    ['config.monitoring?.x?.enabled === true', 'opt-in'],
    ['config.monitoring?.x?.enabled !== true', 'opt-in'],
    ['!config.monitoring?.x?.enabled', 'opt-in'],
    ['config.monitoring?.x?.enabled && go()', 'opt-in'],
    ['config.monitoring?.x?.enabled ?? false', 'opt-in'],
    ['config.monitoring?.x?.enabled || false', 'opt-in'],
    ['config.monitoring?.x?.enabled !== false', 'on-unless-false'],
    ['config.monitoring?.x?.enabled ?? true', 'on-unless-false'],
    ['config.monitoring?.x?.enabled || other', 'other'],
  ])('%s → %s', (expr, form) => {
    expect(one(`${cfg}${expr}; }`).form).toBe(form);
  });
  it('practice reads of dryRun, including inside a nullish chain', () => {
    expect(one(`${cfg}config.monitoring?.x?.dryRun !== false; }`).form).toBe('practice-unless-false');
    expect(one(`${cfg}config.monitoring?.x?.dryRun === false; }`).form).toBe('practice-unless-false');
    expect(one(`${cfg}config.monitoring?.x?.dryRun ?? true; }`).form).toBe('practice-unless-false');
    expect(scan(`function f(config: InstarConfig, b: any) { return (config.monitoring?.x?.dryRun ?? b?.dryRun) !== false; }`).every(r => r.form === 'practice-unless-false')).toBe(true);
  });
  it('an if, a ternary and a multi-line expression', () => {
    expect(one(`function f(config: InstarConfig) { if (config.monitoring?.x?.enabled) { go(); } }`).form).toBe('opt-in');
    expect(one(`function f(config: InstarConfig) { return config.monitoring?.x?.enabled ? 1 : 2; }`).form).toBe('opt-in');
    expect(one(`function f(config: InstarConfig) { return config.monitoring\n  ?.x\n  ?.enabled\n  === true; }`).form).toBe('opt-in');
  });
  it('the dev gate, directly or through a nullish chain', () => {
    expect(one(`function f(config: InstarConfig) { return resolveDevAgentGate(config.monitoring?.x?.enabled, config); }`).form).toBe('dev-gate');
    expect(one(`function f(config: InstarConfig, b: any) { return resolveDevAgentGate(config.monitoring?.x?.enabled ?? b.enabled, config); }`).form).toBe('dev-gate');
  });
  it('a DEFAULT object and a destructuring default', () => {
    const r = scan(`const DEFAULT_X_CONFIG = { enabled: false, dryRun: true }; const DEFAULT_Y = { enabled: true };`);
    expect(r.map(x => x.form)).toEqual(['default-object', 'default-object', 'default-on']);
    expect(scan(`const SETTINGS = { enabled: false };`)).toEqual([]);
    expect(one(`function f({ enabled = false }: { enabled?: boolean }) { return enabled; }`).form).toBe('opt-in');
  });
  it('liveConfig.get with a type argument and an optional call', () => {
    const a = one(`function f(ctx: any) { return ctx.liveConfig?.get?.<boolean>('contextBudget.deltaHook.enabled', false); }`);
    expect(a).toMatchObject({ form: 'opt-in', path: 'contextBudget.deltaHook.enabled' });
    const b = one(`function f(liveConfig: any) { return liveConfig.get<boolean>('monitoring.x.dryRun', true); }`);
    expect(b).toMatchObject({ form: 'practice-unless-false', path: 'monitoring.x.dryRun' });
  });
  it('an exact declared scalar path, both ways', () => {
    expect(one(`function f(config: InstarConfig) { return config.threadline?.requiredAck !== false; }`, ['threadline.requiredAck'])).toMatchObject({ key: 'exact', form: 'on-unless-false', path: 'threadline.requiredAck' });
    expect(one(`function f(config: InstarConfig) { return config.threadline?.requiredAck === true; }`, ['threadline.requiredAck'])).toMatchObject({ form: 'opt-in' });
  });
  it('comments and string contents are not reads', () => {
    expect(scan(`// config.monitoring.x.enabled === true\nconst s = 'config.monitoring.x.enabled === true';`)).toEqual([]);
  });
});

describe('path provenance', () => {
  it('resolves an agent-config parameter, a loadConfig local, and the trusted property roots', () => {
    expect(one(`function f(config: InstarConfig) { return config.monitoring?.x?.enabled === true; }`).path).toBe('monitoring.x.enabled');
    expect(one(`function f() { const config = loadConfig('.'); return config.monitoring?.x?.enabled === true; }`).path).toBe('monitoring.x.enabled');
    expect(one(`function f(ctx: any) { return ctx.config.monitoring?.x?.enabled === true; }`).path).toBe('monitoring.x.enabled');
    expect(one(`class A { f() { return this.config.monitoring?.x?.enabled === true; } }`).path).toBe('monitoring.x.enabled');
    expect(one(`function f(deps: any) { return deps.config().security?.y?.enabled === true; }`).path).toBe('security.y.enabled');
  });
  it('sees through casts, parentheses and non-null marks, and a cast type literal declares a new top-level key', () => {
    expect(one(`function f(config: InstarConfig) { return (config as { brandNew?: { enabled?: boolean } }).brandNew?.enabled === true; }`).path).toBe('brandNew.enabled');
    expect(one(`function f(ctx: any) { return (ctx.config as any)!.monitoring!.x!.enabled === true; }`).path).toBe('monitoring.x.enabled');
  });
  it('follows a local bound in the same function', () => {
    expect(one(`function f(config: InstarConfig) { const c = config.monitoring?.x ?? {}; return c.enabled === true; }`).path).toBe('monitoring.x.enabled');
  });
  it('paired: the same expression on an unrelated config parameter stays unresolved', () => {
    expect(one(`function f(config: { monitoring?: { x?: { enabled?: boolean } } }) { return config.monitoring?.x?.enabled === true; }`).path).toBeNull();
    expect(one(`function f(opts: { config: any }) { return opts.config.monitoring?.x?.enabled === true; }`).path).toBeNull();
  });
  it('a first segment that is not an agent-config key stays unresolved', () => {
    expect(one(`function f(config: InstarConfig) { return config.cache?.enabled === true; }`).path).toBeNull();
  });
});

describe('helpers', () => {
  it('literalKeyPaths, devGatedPaths, instarConfigKeys, stripSwitch', () => {
    expect([...literalKeyPaths('d.ts', `const D = { monitoring: { x: { enabled: false, dryRun: true }, y: {} } };`)].sort()).toEqual(['monitoring.x.dryRun', 'monitoring.x.enabled']);
    expect([...devGatedPaths(`{ configPath: 'monitoring.a.enabled' }, { configPath: "b.c" }`)].sort()).toEqual(['b.c', 'monitoring.a']);
    expect([...instarConfigKeys(`export interface InstarConfig { monitoring?: X; 'quoted': Y; }`)].sort()).toEqual(['monitoring', 'quoted']);
    expect(stripSwitch('a.b.enabled')).toBe('a.b');
    expect(stripSwitch('a.b.dryRun')).toBe('a.b');
  });
});
