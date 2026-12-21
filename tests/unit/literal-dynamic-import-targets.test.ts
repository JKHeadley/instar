// safe-fs-allow: test fixture cleanup uses SafeFsExecutor.
/**
 * The console models (needsRoutes.ts) and the member-loss preflight types (GraphOwnerMemberLossAction.ts)
 * load through PLAIN STRING import() targets. The verifier's import scan (runtimeImportGraph.ts) follows only
 * literal targets and refuses any computed one by design, so a computed target in either file made every test
 * that builds the server lose its isolated re-run (needsRoutes.ts:252 did so in six failed full runs, 16-20 Dec).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { runtimeSpecifiers } from '../../src/localVerify/runtimeImportGraph.js';
import { loadTypescript } from '../../src/localVerify/skipRatchet.js';
import { createNeedsComposer, resolveConsoleDir } from '../../src/server/needsRoutes.js';

const ts = loadTypescript();
const ROOT = path.resolve(__dirname, '../..');
const specsOf = (rel: string) => runtimeSpecifiers(ts, path.join(ROOT, rel), fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const off = async () => ({ status: 503, body: { error: 'off' } });
const composer = (consoleDir?: string) => createNeedsComposer({ read: off, consoleDir, agentName: () => 'Echo', machineId: () => 'm_self', now: () => Date.parse('2026-12-20T12:00:00Z') });

describe('dynamic imports the verifier scan can follow', () => {
  it('needsRoutes.ts scans without a refusal and names the three console models as edges', () => {
    const s = specsOf('src/server/needsRoutes.ts');
    for (const m of ['needs', 'home', 'work']) expect(s).toContain(`../../dashboard/console/${m}-model.js`);
  });

  it('GraphOwnerMemberLossAction.ts scans without a refusal and names the preflight types as an edge', () => {
    expect(specsOf('src/server/GraphOwnerMemberLossAction.ts')).toContain('../core/GraphMemberLossHeldPreflight.js');
  });

  it('the literal targets are the packaged console the folder lookup finds', () => {
    for (const m of ['needs', 'home', 'work']) expect(fs.existsSync(path.join(resolveConsoleDir(), `${m}-model.js`))).toBe(true);
    expect(resolveConsoleDir()).toBe(path.join(ROOT, 'dashboard', 'console'));
  });
});

describe('the injected console folder', () => {
  it('the packaged console, given explicitly or left out, loads the models', async () => {
    for (const dir of [path.join(ROOT, 'dashboard', 'console'), undefined]) {
      const a = await composer(dir).owner();
      expect(Array.isArray(a.items)).toBe(true);
    }
  });

  it('a folder that is not the packaged console is refused with a plain reason, never loaded from', async () => {
    const other = fs.mkdtempSync(path.join(os.tmpdir(), 'not-the-console-'));
    try {
      fs.writeFileSync(path.join(other, 'needs-model.js'), 'throw new Error("must never load");\n');
      for (const run of [() => composer(other).owner(), () => composer(other).team({ status: 200, body: {} })]) {
        const err = await run().then(() => null, (e: unknown) => e as Error);
        expect(err?.message).toBe('Console models load only from the packaged console.');
        // The reason reaches the caller through operatorError: neither folder's path is in it.
        expect(err?.message).not.toContain(other);
        expect(err?.message).not.toContain(ROOT);
      }
    } finally {
      SafeFsExecutor.safeRmSync(other, { recursive: true, force: true, operation: 'tests/unit/literal-dynamic-import-targets.test.ts:other-folder' });
    }
  });
});
