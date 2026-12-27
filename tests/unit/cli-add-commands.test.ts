/**
 * `instar add telegram | email | quota | sentry`, run as the built program (dist/cli.js, which the
 * lane's globalSetup builds) in a project of its own.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { waitDeadlineMs } from '../helpers/loadScale.js';
import { createTempProject } from '../helpers/setup.js';
import type { TempProject } from '../helpers/setup.js';

const CLI = path.join(process.cwd(), 'dist', 'cli.js');

describe('CLI add commands', () => {
  let project: TempProject;

  beforeEach(() => {
    project = createTempProject();
  });

  afterEach(() => {
    project.cleanup();
  });

  it('each command writes its own part, replaces its old one and keeps the rest', { timeout: 240_000 }, () => {
    expect(fs.existsSync(CLI), 'dist/cli.js must be built before this lane').toBe(true);
    const dir = fs.realpathSync(project.dir);
    const configPath = path.join(dir, '.instar', 'config.json');
    const other = { type: 'slack', enabled: false, config: { channel: 'demo' } };
    fs.writeFileSync(configPath, JSON.stringify({
      projectName: 'test-project',
      port: 4040,
      messaging: [
        { type: 'telegram', enabled: true, config: { token: 'old', chatId: '-1' } },
        other,
        { type: 'email', enabled: true, config: { credentialsFile: './old.json' } },
      ],
      // No monitoring section: the first command that needs it has to make it.
    }));
    const add = (...args: string[]): void => {
      execFileSync(process.execPath, [CLI, 'add', ...args], {
        cwd: dir,
        env: { ...process.env, HOME: dir, USERPROFILE: dir, INSTAR_TEST_REGISTRY_DIR: path.join(dir, '.instar') },
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: waitDeadlineMs(50_000),
      });
    };

    add('telegram', '--token', 'invented', '--chat-id', '-100123');
    add('email', '--credentials-file', './new.json');
    add('sentry', '--dsn', 'first-dsn'); // makes the section
    add('quota', '--state-file', './quota.json'); // keeps sentry
    expect(JSON.parse(fs.readFileSync(configPath, 'utf-8')).monitoring).toEqual({
      quotaTracking: true,
      quotaStateFile: './quota.json',
      sentry: { enabled: true, dsn: 'first-dsn' },
    });
    add('sentry', '--dsn', 'invented-dsn'); // replaces sentry, keeps quota

    expect(JSON.parse(fs.readFileSync(configPath, 'utf-8'))).toEqual({
      projectName: 'test-project',
      port: 4040,
      messaging: [
        other,
        { type: 'telegram', enabled: true, config: { token: 'invented', chatId: '-100123', pollIntervalMs: 2000 } },
        { type: 'email', enabled: true, config: { credentialsFile: './new.json', tokenFile: path.join(dir, '.instar', 'gmail-token.json') } },
      ],
      monitoring: {
        quotaTracking: true,
        quotaStateFile: './quota.json',
        sentry: { enabled: true, dsn: 'invented-dsn' },
      },
    });
    expect(fs.readdirSync(path.dirname(configPath)).filter((name) => name.endsWith('.tmp'))).toEqual([]);
  });

  describe('corrupted config handling', () => {
    it('add commands source has try-catch around JSON.parse', () => {
      const cliSource = fs.readFileSync(
        path.join(process.cwd(), 'src/cli.ts'),
        'utf-8'
      );

      // Count how many times addTelegram/addSentry/addEmail/addQuota read config
      // Each should have a try-catch around JSON.parse
      const jsonParseCount = (cliSource.match(/JSON\.parse\(fs\.readFileSync\(configPath/g) || []).length;
      const tryCatchCount = (cliSource.match(/Failed to parse \.instar\/config\.json/g) || []).length;

      // Every JSON.parse of configPath should have a corresponding error message
      expect(tryCatchCount).toBe(jsonParseCount);
      expect(tryCatchCount).toBeGreaterThanOrEqual(4); // telegram, sentry, email, quota
    });
  });
});
