// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Account-move continuity (docs/specs/account-move-continuity-repair.md, agent
 * awareness): existing agents' CLAUDE.md said every account move kept the
 * conversation. migrateClaudeMd rewrites that continuity sentence and replaces
 * the V2 expired-login bullet in place, is idempotent, and leaves a
 * hand-edited line alone.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  INTERACTIVE_LOGIN_EXPIRED_BULLET,
  INTERACTIVE_LOGIN_EXPIRED_BULLET_V2,
  INTERACTIVE_LOGIN_EXPIRED_MARKER,
} from '../../src/scaffold/templates.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const OLD_CLAIM = 'resumes on another eligible account (conversation preserved via `--resume`), never dies.';
const NEW_CLAIM = 'resumes on another eligible account (the conversation carries over when the move can prove it is resumable; otherwise the move is refused or waits while the account can still answer, or says the session started fresh), never dies.';
const CONTINUITY_UPGRADE = 'CLAUDE.md: continuity guarantee no longer claims every move keeps the conversation';
const BULLET_UPGRADE = 'CLAUDE.md: interactive expired-login bullet says a move reports whether the conversation continued';

function newMigrator(projectDir: string): PostUpdateMigrator {
  return new PostUpdateMigrator({
    projectDir,
    stateDir: path.join(projectDir, '.instar'),
    port: 4042,
    hasTelegram: false,
    projectName: 'test',
  });
}

function runClaudeMdMigration(migrator: PostUpdateMigrator): MigrationResult {
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (migrator as unknown as { migrateClaudeMd(r: MigrationResult): void }).migrateClaudeMd(result);
  return result;
}

const EXISTING_SECTION = `
**Subscription Pool (multi-account quota + auto-swap + enrollment)** — Hold ALL of your subscriptions for a provider and use them as one pool.
- **Continuity guarantee** — a long session that hits its account's quota ${OLD_CLAIM} Manual lever: \`POST /subscription-pool/swap\` \`{"sessionName":"...","exhaustedAccountId":"..."}\`.
- **When to use** (PROACTIVE): "how much quota is left across my accounts?" Single-account pools are a no-op.
`;

describe('PostUpdateMigrator — account-move continuity wording', () => {
  let projectDir: string;
  let claudeMdPath: string;

  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-move-continuity-md-'));
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    claudeMdPath = path.join(projectDir, 'CLAUDE.md');
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(projectDir, {
      recursive: true,
      force: true,
      operation: 'tests/unit/PostUpdateMigrator-accountMoveContinuity.test.ts:cleanup',
    });
  });

  it('the new sentence is the template wording (the migrator and the template agree)', () => {
    const templates = fs.readFileSync(path.join(ROOT, 'src/scaffold/templates.ts'), 'utf-8');
    // The template literal escapes backticks; the replacement text has none, so it appears verbatim.
    expect(templates).toContain(NEW_CLAIM);
    expect(templates).not.toContain('(conversation preserved via \\`--resume\\`), never dies.');
    expect(INTERACTIVE_LOGIN_EXPIRED_BULLET).not.toBe(INTERACTIVE_LOGIN_EXPIRED_BULLET_V2);
    expect(INTERACTIVE_LOGIN_EXPIRED_BULLET_V2).toContain('(conversation preserved;');
    expect(INTERACTIVE_LOGIN_EXPIRED_BULLET).toContain('the conversation continues when it can be proved resumable, and the move reports which');
    expect(INTERACTIVE_LOGIN_EXPIRED_BULLET).not.toContain('(conversation preserved;');
  });

  it('rewrites the old continuity sentence into the new wording', () => {
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n' + EXISTING_SECTION);
    const result = runClaudeMdMigration(newMigrator(projectDir));
    expect(result.errors).toEqual([]);
    expect(result.upgraded).toContain(CONTINUITY_UPGRADE);
    const after = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after).not.toContain(OLD_CLAIM);
    expect(after).toContain(`a long session that hits its account's quota ${NEW_CLAIM} Manual lever:`);
    expect(after.split(NEW_CLAIM).length - 1).toBe(1);
  });

  it('replaces INTERACTIVE_LOGIN_EXPIRED_BULLET_V2 with the current bullet', () => {
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n' + EXISTING_SECTION + '\n' + INTERACTIVE_LOGIN_EXPIRED_BULLET_V2 + '\n');
    const result = runClaudeMdMigration(newMigrator(projectDir));
    expect(result.upgraded).toContain(BULLET_UPGRADE);
    const after = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after).not.toContain(INTERACTIVE_LOGIN_EXPIRED_BULLET_V2);
    expect(after).toContain(INTERACTIVE_LOGIN_EXPIRED_BULLET);
    expect(after.split(INTERACTIVE_LOGIN_EXPIRED_MARKER).length - 1).toBe(1);
  });

  it('a file already carrying the current bullet is not reported as upgraded by this step', () => {
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n' + EXISTING_SECTION + '\n' + INTERACTIVE_LOGIN_EXPIRED_BULLET + '\n');
    const result = runClaudeMdMigration(newMigrator(projectDir));
    expect(result.upgraded).not.toContain(BULLET_UPGRADE);
    const after = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after.split(INTERACTIVE_LOGIN_EXPIRED_BULLET).length - 1).toBe(1);
  });

  it('is idempotent: a second run makes no change', () => {
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n' + EXISTING_SECTION + '\n' + INTERACTIVE_LOGIN_EXPIRED_BULLET_V2 + '\n');
    runClaudeMdMigration(newMigrator(projectDir));
    const afterFirst = fs.readFileSync(claudeMdPath, 'utf-8');
    const second = runClaudeMdMigration(newMigrator(projectDir));
    const afterSecond = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(afterSecond).toBe(afterFirst);
    expect(second.upgraded).not.toContain(CONTINUITY_UPGRADE);
    expect(second.upgraded).not.toContain(BULLET_UPGRADE);
  });

  it('leaves a hand-edited continuity line and a hand-edited bullet alone', () => {
    const handEditedClaim = 'resumes on another eligible account (conversation preserved via `--resume`, usually), never dies.';
    const handEditedBullet = INTERACTIVE_LOGIN_EXPIRED_BULLET_V2.replace('(conversation preserved;', '(conversation preserved, as I tested;');
    expect(handEditedBullet).not.toBe(INTERACTIVE_LOGIN_EXPIRED_BULLET_V2);
    const section = EXISTING_SECTION.replace(OLD_CLAIM, handEditedClaim);
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n' + section + '\n' + handEditedBullet + '\n');
    const result = runClaudeMdMigration(newMigrator(projectDir));
    expect(result.upgraded).not.toContain(CONTINUITY_UPGRADE);
    expect(result.upgraded).not.toContain(BULLET_UPGRADE);
    const after = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after).toContain(handEditedClaim);
    expect(after).toContain(handEditedBullet);
    expect(after).not.toContain(NEW_CLAIM);
    // The marker is still present, so the current bullet is not appended beside the hand edit.
    expect(after).not.toContain(INTERACTIVE_LOGIN_EXPIRED_BULLET);
  });
});
