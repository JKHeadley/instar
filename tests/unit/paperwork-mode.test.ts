// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Unit tests — scripts/lib/paperwork-mode.mjs.
 *
 * The one switch that turns the local paperwork checks in pre-push-gate.js and
 * instar-dev-precommit.js from REFUSE into WARN-AND-RECORD. OFF by default; ON
 * only for INSTAR_PAPERWORK_MODE=warn or a ~/.instar/paperwork-mode file whose
 * trimmed content is "warn". Recording an owed item must never throw.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { resolvePaperworkMode, owePaperwork, paperworkModeBanner, PAPERWORK_WARN_PREFIX } from '../../scripts/lib/paperwork-mode.mjs';

describe('paperwork-mode resolution', () => {
  let home: string;

  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'paperwork-mode-'));
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/paperwork-mode.test.ts:afterEach' });
  });

  function writeModeFile(content: string): void {
    fs.mkdirSync(path.join(home, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(home, '.instar', 'paperwork-mode'), content);
  }

  it('absent env and absent file → refuse (the default)', () => {
    expect(resolvePaperworkMode({ env: { HOME: home } })).toBe('refuse');
  });

  it('INSTAR_PAPERWORK_MODE=warn → warn', () => {
    expect(resolvePaperworkMode({ env: { HOME: home, INSTAR_PAPERWORK_MODE: 'warn' } })).toBe('warn');
  });

  it('env warn wins even under VITEST (that is how tests turn it on)', () => {
    expect(resolvePaperworkMode({ env: { HOME: home, VITEST: 'true', INSTAR_PAPERWORK_MODE: 'warn' } })).toBe('warn');
  });

  it('garbage env values → refuse', () => {
    for (const value of ['', 'WARN', 'on', '1', 'true', 'refuse', 'warn please']) {
      expect(resolvePaperworkMode({ env: { HOME: home, INSTAR_PAPERWORK_MODE: value } })).toBe('refuse');
    }
  });

  it('file containing "warn" (trimmed) → warn', () => {
    writeModeFile('  warn\n');
    expect(resolvePaperworkMode({ env: { HOME: home } })).toBe('warn');
  });

  it('file with garbage content → refuse', () => {
    for (const content of ['', 'refuse', 'Warn', 'warn-ish', 'warn\nextra']) {
      writeModeFile(content);
      expect(resolvePaperworkMode({ env: { HOME: home } })).toBe('refuse');
    }
  });

  it('the file is ignored under VITEST so a machine with the switch on cannot change refusal tests', () => {
    writeModeFile('warn');
    expect(resolvePaperworkMode({ env: { HOME: home, VITEST: 'true' } })).toBe('refuse');
  });

  it('a mode path that is a directory (unreadable as a file) → refuse, no throw', () => {
    fs.mkdirSync(path.join(home, '.instar', 'paperwork-mode'), { recursive: true });
    expect(resolvePaperworkMode({ env: { HOME: home } })).toBe('refuse');
  });
});

describe('owePaperwork', () => {
  let home: string;

  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'paperwork-owed-'));
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/paperwork-mode.test.ts:afterEach' });
  });

  it('prints the warning block and appends one JSON line per owed item', () => {
    const logged: string[] = [];
    const message = 'x'.repeat(500);
    owePaperwork({ hook: 'pre-push', check: 'version-lower', message, env: { HOME: home }, log: (l: string) => logged.push(l) });
    owePaperwork({ hook: 'pre-commit', check: 'instar-dev-trace', message: 'trace owed', env: { HOME: home }, log: (l: string) => logged.push(l) });

    expect(logged.join('\n')).toContain(`${PAPERWORK_WARN_PREFIX} version-lower`);
    const lines = fs.readFileSync(path.join(home, '.instar', 'paperwork-owed.jsonl'), 'utf8').trim().split('\n');
    expect(lines).toHaveLength(2);
    const first = JSON.parse(lines[0]);
    expect(first).toMatchObject({ hook: 'pre-push', check: 'version-lower' });
    expect(first.message).toHaveLength(300);
    expect(Number.isNaN(Date.parse(first.ts))).toBe(false);
    // No cwd given → no git lookups → no branch/head fields.
    expect(first.branch).toBeUndefined();
    expect(first.head).toBeUndefined();
    expect(JSON.parse(lines[1])).toMatchObject({ hook: 'pre-commit', check: 'instar-dev-trace', message: 'trace owed' });
  });

  it('a write failure prints one line and never throws', () => {
    // HOME is a regular FILE, so creating HOME/.instar fails.
    const fileHome = path.join(home, 'not-a-dir');
    fs.writeFileSync(fileHome, 'x');
    const logged: string[] = [];
    expect(() =>
      owePaperwork({ hook: 'pre-push', check: 'release-note-missing', message: 'm', env: { HOME: fileHome }, log: (l: string) => logged.push(l) }),
    ).not.toThrow();
    expect(logged.filter((l) => l.includes('could not record owed paperwork'))).toHaveLength(1);
  });

  it('banner names the record file', () => {
    expect(paperworkModeBanner()).toBe('paperwork mode: warn (owed items recorded in ~/.instar/paperwork-owed.jsonl)');
  });
});
