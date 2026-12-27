/**
 * Unit tests — Upgrade guide infrastructure validation.
 *
 * Ensures:
 * - All existing upgrade guides have required sections
 * - The upgrade-notify session prompt includes memory internalization
 * - The session-start hook loads the feature guide
 * - The UpgradeGuideProcessor correctly finds and delivers guides
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

describe('Upgrade Guide Infrastructure', () => {
  const upgradesDir = path.join(ROOT, 'upgrades');

  describe('existing guides are well-formed', () => {
    const allGuideFiles = fs.existsSync(upgradesDir)
      ? fs.readdirSync(upgradesDir).filter(f => f.endsWith('.md'))
      : [];
    // NEXT.md is the pending guide for the next release — validated separately.
    // *.eli16.md files are plain-English companion overviews (per the
    // instar-dev pre-commit gate's ELI16 requirement); they have their own
    // shape (no "What Changed" / "What to Tell Your User" headers, sibling
    // filename rather than semver). Excluded from the technical-guide shape
    // checks.
    const versionedGuides = allGuideFiles.filter(f => f !== 'NEXT.md' && !f.endsWith('.eli16.md'));

    it('has at least one upgrade guide', () => {
      expect(allGuideFiles.length).toBeGreaterThan(0);
    });

    // One case per rule over all guides (thousands of them), naming every guide that breaks it.
    const guides = versionedGuides.map(file => ({ file, content: fs.readFileSync(path.join(upgradesDir, file), 'utf-8') }));
    const breaking = (ok: (guide: { file: string; content: string }) => boolean) => guides.filter(g => !ok(g)).map(g => `upgrades/${g.file}`);

    it('every published guide has a "What Changed" section', () => {
      expect(breaking(g => g.content.includes('## What Changed'))).toEqual([]);
    });

    it('every published guide has a "What to Tell Your User" section', () => {
      expect(breaking(g => g.content.includes('## What to Tell Your User'))).toEqual([]);
    });

    it('every published guide has a "Summary of New Capabilities" section', () => {
      expect(breaking(g => g.content.includes('## Summary of New Capabilities'))).toEqual([]);
    });

    it('every published guide has substantial content (> 200 chars)', () => {
      expect(breaking(g => g.content.length > 200)).toEqual([]);
    });

    it('every published guide has a filename that matches the semver pattern', () => {
      expect(breaking(g => /^\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?\.md$/.test(g.file))).toEqual([]);
    });

    // NEXT.md convention — if present, must be well-formed
    const nextMdPath = path.join(upgradesDir, 'NEXT.md');
    if (fs.existsSync(nextMdPath)) {
      describe('upgrades/NEXT.md (pending release guide)', () => {
        const content = fs.readFileSync(nextMdPath, 'utf-8');

        it('has "What Changed" section', () => {
          expect(content).toContain('## What Changed');
        });

        it('has "What to Tell Your User" section', () => {
          expect(content).toContain('## What to Tell Your User');
        });

        it('has "Summary of New Capabilities" section', () => {
          expect(content).toContain('## Summary of New Capabilities');
        });

        it('has substantial content (> 200 chars)', () => {
          expect(content.length).toBeGreaterThan(200);
        });
      });
    }
  });

  it.each(['', '/usr/bin:/bin'])('prints a working acknowledgment after update with PATH=%s', PATH => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent's $home "));
    try {
      const stateDir = path.join(root, '.instar');
      const hook = path.join(stateDir, 'hooks/instar/session-start.sh');
      fs.mkdirSync(path.dirname(hook), { recursive: true });
      fs.writeFileSync(hook, 'echo "run: instar upgrade-ack"');
      const migrator = new PostUpdateMigrator({ stateDir, projectDir: root, port: 4040, hasTelegram: false, projectName: 'test' });
      const result = { upgraded: [], errors: [], skipped: [] };
      (migrator as unknown as { migrateHooks(r: typeof result): void }).migrateHooks(result);
      const other = path.join(root, 'second home');
      fs.mkdirSync(other);
      const copy = path.join(other, 'session-start.sh');
      fs.copyFileSync(hook, copy);
      const printed = (file: string, home: string) => {
        const part = fs.readFileSync(file, 'utf8').split('in every future session"')[1].split('  echo ""')[0];
        const env = { PATH, CLAUDE_PROJECT_DIR: '.', INSTAR_AGENT_HOME: home };
        return execFileSync('/bin/bash', ['-c', part], { cwd: root, env, encoding: 'utf8' }).trim().split('run: ')[1];
      };
      expect(printed(hook, '')).toBe('instar upgrade-ack');
      for (const dir of [root, other]) {
        const node = path.join(dir, '.instar/bin/node');
        const cli = path.join(dir, '.instar/shadow-install/node_modules/instar/dist/cli.js');
        fs.mkdirSync(path.dirname(node), { recursive: true });
        fs.symlinkSync(process.execPath, node);
        fs.mkdirSync(path.dirname(cli), { recursive: true });
        fs.writeFileSync(cli, 'console.log(require("node:fs").realpathSync(process.argv[1]), ...process.argv.slice(2))');
        const command = dir === root ? printed(hook, '') : printed(copy, other);
        expect(command).toContain('dist/cli.js');
        expect(execFileSync('/bin/bash', ['-c', command], { env: { PATH }, encoding: 'utf8' }).trim())
          .toBe(fs.realpathSync(cli) + ' upgrade-ack');
      }
    } finally {
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/upgrade-guide-check.test.ts' });
    }
  });

  describe('session-start hook loads feature guide', () => {
    const migrator = new PostUpdateMigrator({
      projectDir: ROOT,
      stateDir: path.join(ROOT, '.instar'),
      port: 4040,
      hasTelegram: true,
      projectName: 'test',
    });
    const hookContent = migrator.getHookContent('session-start');

    it('calls /capabilities endpoint', () => {
      expect(hookContent).toContain('/capabilities');
    });

    it('extracts and outputs featureGuide triggers', () => {
      expect(hookContent).toContain('featureGuide');
      expect(hookContent).toContain('YOUR CAPABILITIES');
    });

    it('loads topic context before identity', () => {
      const topicIdx = hookContent.indexOf('CONVERSATION CONTEXT');
      const identityIdx = hookContent.indexOf('Identity:');
      expect(topicIdx).toBeLessThan(identityIdx);
      expect(topicIdx).toBeGreaterThan(-1);
    });

    it('outputs actual summary and messages, not just pointers', () => {
      expect(hookContent).toContain('SUMMARY OF CONVERSATION SO FAR');
      expect(hookContent).toContain('RECENT MESSAGES');
      // Should NOT have the old placeholder
      expect(hookContent).not.toContain('Read the thread history file for details');
    });
  });

  describe('upgrade-notify session includes memory internalization', () => {
    // Prompt building was extracted to UpgradeNotifyManager for testability
    const notifyManagerPath = path.join(ROOT, 'src', 'core', 'UpgradeNotifyManager.ts');
    const notifyContent = fs.readFileSync(notifyManagerPath, 'utf-8');

    it('instructs agent to update MEMORY.md', () => {
      expect(notifyContent).toContain('Update your memory');
      expect(notifyContent).toContain('MEMORY.md');
    });

    it('does NOT say "That is ALL" (allows memory update step)', () => {
      expect(notifyContent).not.toContain('That is ALL');
    });

    it('includes all three steps (notify, memory, acknowledge)', () => {
      expect(notifyContent).toContain('Step 1: Notify your user');
      expect(notifyContent).toContain('Step 2: Update your memory');
      expect(notifyContent).toContain('Step 3: Acknowledge');
      expect(notifyContent).toContain('instar upgrade-ack');
    });

    it('UpgradeNotifyManager exists and is exported', () => {
      const managerPath = path.join(ROOT, 'src', 'core', 'UpgradeNotifyManager.ts');
      expect(fs.existsSync(managerPath)).toBe(true);
      const content = fs.readFileSync(managerPath, 'utf-8');
      expect(content).toContain('class UpgradeNotifyManager');
    });
  });

  describe('PostUpdateMigrator includes memory internalization', () => {
    const migratorPath = path.join(ROOT, 'src', 'core', 'PostUpdateMigrator.ts');
    const migratorContent = fs.readFileSync(migratorPath, 'utf-8');

    it('instructs agent to update MEMORY.md in upgrade guide section', () => {
      expect(migratorContent).toContain('UPDATE YOUR MEMORY');
      expect(migratorContent).toContain('MEMORY.md');
    });
  });
});
