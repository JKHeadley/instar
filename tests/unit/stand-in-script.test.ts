import { afterEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';

let dir = '';
const make = (name: string) => path.join(dir ||= fs.mkdtempSync(path.join(os.tmpdir(), 'stand in-')), name);
afterEach(() => {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/stand-in-script.test.ts' });
  dir = '';
});

describe('writeStandInScript', () => {
  it.each([['by path', true], ['through PATH', false]])('keeps $0, arguments, stdin and exit code, started %s', (_how, byPath) => {
    const file = writeStandInScript(make('fake'), '#!/bin/sh\nprintf "%s|" "$0" "$#" "$@"\ncat\nexit 7\n');
    const r = spawnSync(byPath ? file : 'fake', ['a b', '', 'c'], { input: 'IN', encoding: 'utf8', env: { PATH: `${dir}:/usr/bin:/bin` } });
    expect([r.stdout, r.status]).toEqual([`${file}|3|a b||c|IN`, 7]);
  });

  it('runs bash text under bash, and shares one file between stand-ins of the same shell', () => {
    const a = writeStandInScript(make('a'), '#!/bin/bash\nset -euo pipefail\nx=(1 "2 3"); [[ ${#x[@]} == 2 ]] && echo "${x[1]}"\n');
    const b = writeStandInScript(make('b'), '#!/bin/bash\necho b\n');
    expect(spawnSync(a, { encoding: 'utf8' }).stdout).toBe('2 3\n');
    expect(spawnSync(b, { encoding: 'utf8' }).stdout).toBe('b\n');
    expect(fs.statSync(a).ino).toBe(fs.statSync(b).ino);
  });

  it('changes only its own text when written again, and leaves the shared file read-only', () => {
    const a = writeStandInScript(make('a'), '#!/bin/sh\necho one\n');
    const b = writeStandInScript(make('b'), '#!/bin/sh\necho other\n');
    writeStandInScript(a, '#!/bin/sh\necho two\n');
    expect([a, b].map((f) => spawnSync(f, { encoding: 'utf8' }).stdout)).toEqual(['two\n', 'other\n']);
    expect(fs.statSync(a).mode & 0o222).toBe(0);
  });

  it('refuses anything but a plain sh or bash script', () => {
    expect(() => writeStandInScript(make('n'), '#!/usr/bin/env node\n')).toThrow(/plain sh or bash/);
  });
});
