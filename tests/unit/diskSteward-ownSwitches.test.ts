/**
 * The cleanup that is on from the start clears only what can be fetched again.
 * Xcode build files and old transcripts have their own switch (docs/specs/disk-steward.md §3.6).
 * Real wiring, real child function, a made-up home folder; only the program start is a stand-in.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDiskSteward, type DiskStewardConfig } from '../../src/monitoring/diskSteward/wiring.js';
import { realPruneSeams } from '../../src/monitoring/diskSteward/pruneCategories.js';
import { parseArgs, runPruneChild } from '../../src/monitoring/diskStewardMain.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const GiB = 1024 ** 3;
let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'disk-own-switches-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/diskSteward-ownSwitches.test.ts' }); });

async function clean(prune: DiskStewardConfig['prune'], request: { trigger: 'auto' | 'manual'; dryRun: boolean }) {
  const cache = path.join(dir, '.npm');
  fs.mkdirSync(path.join(cache, '_cacache'), { recursive: true });
  const build = path.join(dir, 'Library', 'Developer', 'Xcode', 'DerivedData', `Demo-${'a'.repeat(28)}`);
  fs.mkdirSync(build, { recursive: true });
  const old = new Date(Date.now() - 72 * 3_600_000);
  fs.utimesSync(build, old, old);
  const { runner } = createDiskSteward({
    readConfig: () => ({ diskSteward: { prune } }),
    stateDir: path.join(dir, '.instar'), agentHome: dir, agentName: 'demo', machineId: 'm_demo', machineName: () => 'Demo',
    isHolder: () => false, peers: () => [], authToken: undefined,
    getTopicId: () => null, setTopicId: () => {}, canCreateTopic: () => false,
  });
  let argv: string[] = [];
  (runner as unknown as { seams: Record<string, unknown> }).seams = {
    spawnChild(args: string[]) { argv = args; return { pid: undefined }; },
    groupAlive: () => false, groupCommands: () => [], findGroupByArg: () => null, killGroup: () => {},
    readFile: () => null, writeFile: () => true, now: Date.now, setTimer: () => ({ cancel() {} }),
  };
  runner.start({ ...request, measure: false });
  const removed: string[] = [];
  let npmCleans = 0;
  const result = await runPruneChild(parseArgs(argv)!.input, {
    ...realPruneSeams(), home: dir, platform: 'darwin', processes: async () => [], sizeOf: async () => 7 * GiB,
    run: async (_cmd, args) => { if (args[0] === 'cache') npmCleans++; return { stdout: cache }; },
    remove: async (p) => { removed.push(path.basename(p)); },
  });
  return { kinds: result.categories.map((c) => c.category), removed, npmCleans };
}

describe('own switches of the cleanup', () => {
  it('by itself it clears the npm cache and update leftovers, and leaves Xcode build files and transcripts alone', async () => {
    for (const prune of [{ enabled: true }, { enabled: true, xcodeBuildFiles: false, oldTranscripts: false }]) {
      const r = await clean(prune, { trigger: 'auto', dryRun: false });
      expect(r.kinds).toEqual(['npm-cache', 'update-leftovers']);
      expect(r.npmCleans).toBe(1);
      expect(r.removed).toEqual([]);
    }
  });

  it('each switch brings back exactly its own kind', async () => {
    const xcode = await clean({ enabled: true, xcodeBuildFiles: true }, { trigger: 'auto', dryRun: false });
    expect(xcode.kinds).toEqual(['npm-cache', 'derived-data', 'update-leftovers']);
    expect(xcode.removed).toEqual([`Demo-${'a'.repeat(28)}`]);
    const transcripts = await clean({ enabled: true, oldTranscripts: true }, { trigger: 'auto', dryRun: false });
    expect(transcripts.kinds).toEqual(['npm-cache', 'context-archive', 'update-leftovers']);
    expect(transcripts.removed).toEqual([]);
  });

  it('a cleanup somebody asks for takes Xcode build files too, but old transcripts only with their switch; a plan counts the same', async () => {
    for (const [prune, kinds] of [
      [{ enabled: true }, ['npm-cache', 'derived-data', 'update-leftovers']],
      [{ enabled: false, oldTranscripts: true }, ['npm-cache', 'derived-data', 'context-archive', 'update-leftovers']],
    ] as const) {
      const asked = await clean(prune, { trigger: 'manual', dryRun: false });
      expect(asked.kinds).toEqual(kinds);
      expect(asked.removed).toEqual([`Demo-${'a'.repeat(28)}`]);
      for (const trigger of ['auto', 'manual'] as const) {
        const plan = await clean(prune, { trigger, dryRun: true });
        expect(plan.kinds).toEqual(kinds);
        expect([plan.npmCleans, plan.removed.length]).toEqual([0, 0]);
      }
    }
  });
});
