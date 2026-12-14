/**
 * CMT-3964: the plain updater `instar migrate` forms are answered without loading the full CLI,
 * write nothing, print one small JSON line and exit 0. Everything else goes to the full CLI.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  deferredMigrateOutput,
  deferPlainUpdaterMigrate,
  isPlainUpdaterMigrate,
  MIGRATE_DEFERRED_MESSAGE,
} from '../../src/commands/postUpdateMigrateCommand.js';

describe('plain updater migrate deferral (CMT-3964)', () => {
  const savedExitCode = process.exitCode;
  afterEach(() => { process.exitCode = savedExitCode; });

  it.each([
    [['migrate']],
    [['migrate', '--dir', '/p']],
    [['migrate', '-d', '/p']],
    [['migrate', '--dir=/p']],
  ])('treats %j as a plain updater form', (args) => {
    expect(isPlainUpdaterMigrate(args)).toBe(true);
  });

  it.each([
    [[]],
    [['server', 'start']],
    [['migrate', '--now']],
    [['migrate', '--now', '--dir', '/p']],
    [['migrate', '--dir', '/p', '--now']],
    [['migrate', '--help']],
    [['migrate', 'sync-session-hook']],
    [['migrate', '--dir']],
    [['migrate', '--dir', '--now']],
    [['migrate', '--dir=']],
    [['migrate', '-d', '']],
    [['migrate', '--dir', '/p', 'extra']],
    [['migrate', '--bogus']],
  ])('sends %j to the full CLI', (args) => {
    expect(isPlainUpdaterMigrate(args)).toBe(false);
  });

  it('reports the deferral in the fields a legacy updater parses', () => {
    const out = deferredMigrateOutput();
    expect(out.upgraded).toEqual([]);
    expect(out.errors).toEqual([MIGRATE_DEFERRED_MESSAGE]);
    expect(out.deferred).toBe(true);
    expect(out.upgradeGuide).toBeNull();
    expect(JSON.stringify(out).length).toBeLessThan(1024);
  });

  it('tells a same-version agent to use --now with the same --dir, marked as for agents', () => {
    expect(MIGRATE_DEFERRED_MESSAGE).toContain('(For agents: if the version did not change, run `instar migrate --now --dir <same dir>`.)');
  });

  it('opens with when setup runs, with no command in the operator sentences', () => {
    const operatorSentence = MIGRATE_DEFERRED_MESSAGE.split('(For agents:')[0];
    expect(operatorSentence).toContain('Setup will run when the new version starts.');
    expect(operatorSentence).not.toMatch(/instar|--now|migrate/);
  });

  it('writes exactly one JSON line and sets exit code 0 for a plain form, without exiting', () => {
    const chunks: string[] = [];
    process.exitCode = 1;
    expect(deferPlainUpdaterMigrate(['migrate', '--dir', '/p'], (c) => chunks.push(c))).toBe(true);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].endsWith('\n')).toBe(true);
    expect(JSON.parse(chunks[0])).toEqual(deferredMigrateOutput());
    expect(process.exitCode).toBe(0);
  });

  it('writes nothing and leaves the exit code alone for any other form', () => {
    const chunks: string[] = [];
    process.exitCode = 7;
    expect(deferPlainUpdaterMigrate(['migrate', '--now'], (c) => chunks.push(c))).toBe(false);
    expect(chunks).toHaveLength(0);
    expect(process.exitCode).toBe(7);
  });

  it('keeps the module and the entry free of other imports (they load before the full CLI)', () => {
    const mod = fs.readFileSync(path.join(process.cwd(), 'src/commands/postUpdateMigrateCommand.ts'), 'utf8');
    expect(mod).not.toMatch(/^\s*import\s/m);
    expect(mod).not.toMatch(/\bimport\(/);
    const entry = fs.readFileSync(path.join(process.cwd(), 'src/cliEntry.ts'), 'utf8');
    const staticImports = entry.match(/^\s*import\s.*$/gm) ?? [];
    expect(staticImports).toEqual(["import { deferPlainUpdaterMigrate } from './commands/postUpdateMigrateCommand.js';"]);
  });
});
