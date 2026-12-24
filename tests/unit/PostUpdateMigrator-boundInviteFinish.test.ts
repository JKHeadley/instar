import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function migrate(dir: string) {
  const m = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4321, hasTelegram: true, projectName: 'x' } as never);
  const r = { upgraded: [] as string[], errors: [] as string[], skipped: [] as string[] };
  (m as unknown as { migrateClaudeMd(r: typeof r): void }).migrateClaudeMd(r);
  return r;
}

describe('bound invite Finish migration', () => {
  it('updates an existing pairing section once and is idempotent', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bound-finish-'));
    try {
      fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
      const old = '### Verified Pairing — is my channel to a peer mutually verified before I share a secret?\n'
        + '- `POST /threadline/pairing/invites`\n'
        + '- **Approving is never mine:** then my operator taps Finish (Telegram or the dashboard).\n';
      fs.writeFileSync(path.join(dir, 'CLAUDE.md'), old);
      const first = migrate(dir);
      const after = fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8');
      expect(after).toContain('unless the invite is bound to the exact peer fingerprint');
      expect(first.upgraded).toContain('CLAUDE.md: explained automatic Finish for bound pairing invites');
      const second = migrate(dir);
      expect(second.upgraded).not.toContain('CLAUDE.md: explained automatic Finish for bound pairing invites');
      expect(fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8')).toBe(after);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-boundInviteFinish.test.ts' });
    }
  });
});
