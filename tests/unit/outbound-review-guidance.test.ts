import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';

const old = "The gate FAILS CLOSED (holds the message, queued for retry — never silently delivers) if it can't produce a verdict";
const current = "The gate FAILS CLOSED (this attempt does not send the message) if it can't produce a verdict";
const custom = old.replace('queued for retry', 'I check my own delivery log');
const guides = ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md'];

describe('outbound review guidance', () => {
  it('makes no retry promise on a fresh install', () => {
    const guide = generateClaudeMd('test', 'Test', 4042, false);
    expect(guide.includes(current)).toBe(true);
    expect(guide.includes(old)).toBe(false);
  });

  it.each([['shipped', old, current], ['edited', custom, custom]])(
    'updates the %s clause safely across two updates and all three guides', (_kind, before, after) => {
      const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'review-guidance-'));
      try {
        const stateDir = path.join(projectDir, '.instar');
        fs.mkdirSync(stateDir);
        const files = guides.map(name => path.join(projectDir, name));
        for (const file of files) {
          fs.writeFileSync(file, '# Test\n\n### Outbound Message Gate\n\n' + before + '.\n');
        }
        for (let pass = 0; pass < 2; pass++) {
          const migrator = new PostUpdateMigrator({ projectDir, stateDir, port: 4042, hasTelegram: false, projectName: 'test' });
          const result = { upgraded: [] as string[], errors: [] as string[], skipped: [] as string[] };
          migrator['migrateClaudeMd'](result);
          migrator['migrateFrameworkShadowCapabilities'](result);
          expect(result.errors).toEqual([]);
          for (const file of files) {
            const text = fs.readFileSync(file, 'utf8');
            expect(text.split(after).length - 1, file).toBe(1);
            expect(text.includes(old), file).toBe(false);
            if (before === custom) expect(text.includes(current), file).toBe(false);
          }
        }
      } finally {
        SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/outbound-review-guidance.test.ts' });
      }
    });
});
