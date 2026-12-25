// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readReportFixes } from '../../src/core/reportFixes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const ID = 'fb-1234abcd-567';

describe('readReportFixes', () => {
  let dir: string;
  const note = (version: string, body: string) => fs.writeFileSync(path.join(dir, `${version}.md`), `# Upgrade Guide\n\n## What Changed\n\n${body}\n\n## Evidence\n\nx\n`);
  beforeEach(() => { dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'report-fixes-'))); });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/report-fixes.test.ts' }));

  it.each([['on its own line', `Text.\n\nFixes report ${ID}`], ['with a full stop', `Fixes report ${ID}.`], ['as a list item', `- Fixes report ${ID}`], ['with Windows line ends', `Fixes report ${ID}\r`]])('reads the line %s', async (_name, body) => {
    note('1.3.10', body);
    expect(await readReportFixes('1.3.20', dir)).toEqual(new Map([[ID, '1.3.10']]));
  });

  it.each([
    ['a mention', `Reported as ${ID}.`],
    ['a partial fix', `Fixes ${ID} items 1 and 2.`],
    ['a partial fix that starts like the line', `Fixes report ${ID} items 1 and 2`],
    ['the line inside a sentence', `This change never says Fixes report ${ID}`],
    ['a denial', `Not covered: ${ID}`],
    ['the written example', 'Fixes report fb-xxxxxxxx-xxx'],
  ])('does not count %s', async (_name, body) => {
    note('1.3.10', body);
    expect((await readReportFixes('1.3.20', dir)).size).toBe(0);
  });

  it('takes the newest installed version, by number and not by spelling', async () => {
    for (const v of ['1.3.9', '1.3.10', '1.3.100']) note(v, `Fixes report ${ID}`);
    expect((await readReportFixes('1.3.99', dir)).get(ID)).toBe('1.3.10');
    expect((await readReportFixes('1.3.100', dir)).get(ID)).toBe('1.3.100');
  });

  it('leaves out versions that are not installed and files that are not version notes', async () => {
    note('1.3.30', `Fixes report ${ID}`);
    fs.writeFileSync(path.join(dir, 'NEXT.md'), `Fixes report ${ID}\n`);
    fs.writeFileSync(path.join(dir, '1.3.5.eli16.md'), `Fixes report ${ID}\n`);
    expect((await readReportFixes('1.3.20', dir)).size).toBe(0);
  });

  it('accepts an older fix that was checked by hand only when the note of that version names it', async () => {
    note('1.3.1951', 'Nothing about it (feedback fb-135e3043-add).');
    note('1.3.1952', 'Something else.');
    expect((await readReportFixes('1.3.2000', dir)).size).toBe(0);
    note('1.3.1952', 'The lead came back (feedback fb-135e3043-add).');
    expect((await readReportFixes('1.3.2000', dir)).get('fb-135e3043-add')).toBe('1.3.1952');
  });

  it('fails instead of answering "nothing fixed" when the notes are missing', async () => {
    await expect(readReportFixes('1.3.20', path.join(dir, 'absent'))).rejects.toThrow();
  });

  it('finds every fix checked by hand in the release notes this package ships', async () => {
    const fixes = await readReportFixes('1.3.2471');
    expect(fixes.get('fb-6a8328a1-e98')).toBe('1.3.1950');
    expect(fixes.get('fb-6b354765-24a')).toBe('1.3.1951');
    for (const id of ['fb-135e3043-add', 'fb-962cbcf0-0ae']) expect(fixes.get(id)).toBe('1.3.1952');
    // Its note says "Fixes", but a second cause kept the reported picture alive: not on the list.
    expect(fixes.has('fb-abe77867-a57')).toBe(false);
  });
});
