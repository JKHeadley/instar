/**
 * Unit — the adapter-log reader and the engine-version canary
 * (docs/specs/engine-guard-hooks-agy-gemini.md §2.7): report once per key, offset only to the
 * last complete line, rotation, cap on unknown names, and "unknown" after three failed reads.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { EngineGuardSignals, engineGuardsConfigured, ENGINE_GUARD_UNKNOWN_NAMES_PER_VERSION, type EngineGuardSignalReport } from '../../src/monitoring/EngineGuardSignals.js';

let tmp: string;
let logFile: string;
let reports: EngineGuardSignalReport[];

const line = (o: Record<string, unknown>) => `${JSON.stringify({ t: 'x', engine: 'agy', version: '1.5.21', verdict: 'deny', ...o })}\n`;

function signals(over: Partial<ConstructorParameters<typeof EngineGuardSignals>[0]> = {}) {
  return new EngineGuardSignals({ agentHome: tmp, machineId: 'm1', report: (r) => reports.push(r), ...over });
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-signals-'));
  logFile = path.join(tmp, '.instar', 'logs', 'engine-pretool-adapter.jsonl');
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  reports = [];
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'EngineGuardSignals.test:cleanup' });
});

describe('EngineGuardSignals', () => {
  it('reports an adapter error once per key and keeps counting', async () => {
    fs.writeFileSync(logFile, line({ reason: 'adapter-error:spawn' }) + line({ reason: 'adapter-error:spawn' }));
    const s = signals();
    await s.readPass();
    fs.appendFileSync(logFile, line({ reason: 'adapter-error:spawn' }));
    await s.readPass();
    expect(reports.filter((r) => r.feature === 'engineGuards.adapter')).toHaveLength(1);
    expect(s.countFor('agy|1.5.21|adapter-error:spawn')).toBe(3);
  });

  it('a torn last line is not consumed until it completes', async () => {
    fs.writeFileSync(logFile, line({ reason: 'deadline:gate' }).trimEnd());
    const s = signals();
    await s.readPass();
    expect(reports).toHaveLength(0);
    fs.appendFileSync(logFile, '\n');
    await s.readPass();
    expect(reports).toHaveLength(1);
  });

  it('caps distinct unknown tool names per engine version', async () => {
    let text = '';
    for (let i = 0; i < ENGINE_GUARD_UNKNOWN_NAMES_PER_VERSION + 5; i++) text += line({ reason: 'not-covered', verdict: 'allow', tool: `tool_${i}` });
    fs.writeFileSync(logFile, text);
    await signals().readPass();
    expect(reports.filter((r) => r.feature === 'engineGuards.unknownTool')).toHaveLength(ENGINE_GUARD_UNKNOWN_NAMES_PER_VERSION + 1);
  });

  it('rotates past the size limit and counts the unread bytes from the rotated generation', async () => {
    const one = line({ reason: 'known-other', verdict: 'allow' });
    fs.writeFileSync(logFile, one.repeat(50));
    const s = signals({ rotateBytes: 1000, passBytes: 500, chunkBytes: 200 });
    await s.readPass();
    expect(fs.existsSync(`${logFile}.1`)).toBe(true);
    const consumed = Math.floor(500 / one.length) * one.length; // the offset stops at the last whole line read
    const overflow = reports.find((r) => r.feature === 'engineGuards.logOverflow');
    expect(overflow?.reason).toContain(`${fs.statSync(`${logFile}.1`).size - consumed} bytes`);
  });

  it('a fully read log rotates without an overflow signal', async () => {
    fs.writeFileSync(logFile, line({ reason: 'known-other', verdict: 'allow' }).repeat(20));
    await signals({ rotateBytes: 1000 }).readPass();
    expect(fs.existsSync(`${logFile}.1`)).toBe(true);
    expect(reports.some((r) => r.feature === 'engineGuards.logOverflow')).toBe(false);
  });

  it('a log that cannot be read three times in a row is reported as unknown', async () => {
    const s = signals();
    fs.mkdirSync(logFile); // a directory where the file should be: every read fails
    await s.readPass(); await s.readPass(); await s.readPass();
    expect(reports.filter((r) => r.feature === 'engineGuards.logUnreadable')).toHaveLength(1);
  });

  it('the version canary signals once per unproven version and never for a proven one', async () => {
    const s = signals();
    await s.noteSpawn({ framework: 'gemini-cli', label: 'Gemini CLI', version: '0.80.0', provenVersions: ['0.72.0'] });
    await s.noteSpawn({ framework: 'gemini-cli', label: 'Gemini CLI', version: '0.80.0', provenVersions: ['0.72.0'] });
    await s.noteSpawn({ framework: 'gemini-cli', label: 'Gemini CLI', version: '0.72.0', provenVersions: ['0.72.0'] });
    const canary = reports.filter((r) => r.feature === 'engineGuards.versionCanary');
    expect(canary).toHaveLength(1);
    expect(canary[0].reason).toContain('not yet proven on Gemini CLI 0.80.0');
  });

  it('a canary update and a read pass running together keep both counts (one state lock)', async () => {
    let text = '';
    for (let i = 0; i < 200; i++) text += line({ reason: 'adapter-error:spawn' });
    fs.writeFileSync(logFile, text);
    const s = signals({ chunkBytes: 512 }); // many yields: the canary lands mid-pass without the lock
    const pass = s.readPass();
    const spawns = ['1', '2', '3'].map((v) => s.noteSpawn({ framework: 'antigravity-cli', label: 'Antigravity', version: v, provenVersions: [] }));
    await Promise.all([pass, ...spawns]);
    expect(s.countFor('agy|1.5.21|adapter-error:spawn')).toBe(200);
    for (const v of ['1', '2', '3']) expect(s.countFor(`canary|antigravity-cli|${v}`)).toBe(1);
  });

  it('the boot canary checks every configured guarded engine through the table', async () => {
    const { runBootVersionCanary } = await import('../../src/commands/engineGuardWiring.js');
    const checked: string[] = [];
    await runBootVersionCanary(
      { projectName: 'agent', enabledFrameworks: ['claude-code', 'gemini-cli'], sessions: { framework: 'antigravity-cli', frameworkBinaryPaths: {} } } as never,
      { checkVersion: async (e) => { checked.push(`${e.framework}@${e.version}`); } },
    );
    expect(checked.sort()).toEqual(['antigravity-cli@unknown', 'gemini-cli@unknown']);
  });

  it('engineGuardsConfigured is true only when a guarded engine is configured', () => {
    expect(engineGuardsConfigured(['claude-code', undefined], ['gemini-cli'])).toBe(false);
    expect(engineGuardsConfigured(['claude-code', 'gemini-cli'], ['gemini-cli'])).toBe(true);
  });
});
