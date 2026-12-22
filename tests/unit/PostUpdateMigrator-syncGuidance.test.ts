import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-syncGuidance.test.ts' }); });

function migrator() {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-guidance-')); dirs.push(projectDir);
  const stateDir = path.join(projectDir, '.instar'); fs.mkdirSync(stateDir, { recursive: true });
  const m = new PostUpdateMigrator({ projectDir, stateDir, port: 4040, hasTelegram: false, projectName: 'test' } as never);
  return m as unknown as { patchClaudeMdContent(c: string, r: object): { content: string; patched: boolean } };
}
const result = () => ({ upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] });

const previous = [
  "- **SAFETY — push is opt-in (receive-only by default):** `multiMachine.secretSync.enabled` alone only RECEIVES. Outbound push needs `multiMachine.secretSync.pushEnabled: true`, set ONLY on the machine whose secret store is authoritative. A receive-only machine refuses `sync-now` with 409 — preventing a machine with a stale/divergent store from clobbering good secrets on its peers. `GET /secrets/sync-status` reports `mode` (`full` | `receive-only`).",
  "- **SAFETY — push is opt-in (receive-only by default):** for Cross-Machine Secret Sync, `multiMachine.secretSync.enabled` alone only RECEIVES. Outbound push needs `multiMachine.secretSync.pushEnabled: true`, set ONLY on the machine whose secret store is authoritative. A receive-only machine refuses `POST /secrets/sync-now` with 409 — preventing a machine with a stale/divergent store from clobbering good secrets on its peers. `GET /secrets/sync-status` reports `mode` (`full` | `receive-only`).",
  "- **SAFETY — push is opt-in (receive-only by default):** `enabled` alone only RECEIVES. Outbound push needs `multiMachine.secretSync.pushEnabled: true`, set ONLY on the machine whose secret store is authoritative. A receive-only machine refuses `sync-now` with 409 — this prevents a machine with a stale/divergent store from clobbering peers' good secrets. `GET /secrets/sync-status` reports `mode` (`full` | `receive-only`).",
];
const heading = '## Cross-Machine Secret Sync';
const safety = (text: string) => text.split('\n').filter(line => line.startsWith('- **SAFETY — push is opt-in'));

describe('secret sync instructions', () => {
  it('uses the fresh install rule on both migration paths and all three older defaults', () => {
    const m = migrator();
    const expected = safety(generateClaudeMd('test', 'Echo', 4040, false));
    expect(expected).toHaveLength(1);
    expect(expected[0]).toContain('refuses ordinary');
    for (const input of ['# New', heading, ...previous.map(line => heading + '\n' + line)]) {
      const once = m.patchClaudeMdContent(input, result()).content;
      expect(safety(once)).toEqual(expected);
      expect(once.split('Fill missing logins once')).toHaveLength(2);
      const twice = m.patchClaudeMdContent(once, result()).content;
      expect(safety(twice)).toEqual(expected);
      expect(twice.split('Fill missing logins once')).toHaveLength(2);
    }
  });

  it('keeps an edited safety line intact across updates', () => {
    const m = migrator();
    const custom = previous[0] + ' Follow the local procedure.';
    const once = m.patchClaudeMdContent(heading + '\n' + custom, result()).content;
    expect(safety(m.patchClaudeMdContent(once, result()).content)).toEqual([custom]);
  });
});
