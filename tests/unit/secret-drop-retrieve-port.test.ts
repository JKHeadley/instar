/**
 * Which port the Secret Drop helper asks. The helper runs as a program of its own in a
 * made-up folder; its one way out, `fetch`, is replaced inside it, so nothing on this
 * machine is asked and no real submission exists.
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const HELPER = path.resolve(__dirname, '../../src/templates/scripts/secret-drop-retrieve.mjs');
const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'secret-drop-port-fixture-cleanup' }); });

/** Runs `--names` with this text as config.json (null = no such file); `asked` are the hosts it wanted to ask. */
function names(config: string | null, env: Record<string, string> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'secret-port-'));
  dirs.push(dir);
  fs.mkdirSync(path.join(dir, '.instar'));
  if (config !== null) fs.writeFileSync(path.join(dir, '.instar', 'config.json'), config);
  const stub = path.join(dir, 'fetch.mjs'), log = path.join(dir, 'asked');
  fs.writeFileSync(log, '');
  fs.writeFileSync(stub, `import fs from 'node:fs';\nglobalThis.fetch = async (url) => { fs.appendFileSync(${JSON.stringify(log)}, new URL(url).host + '\\n'); return { ok: true, json: async () => ({ values: { made_up: 'synthetic' } }) }; };\n`);
  const run = spawnSync(process.execPath, ['--import', pathToFileURL(stub).href, HELPER, 'made-up-token', '--names'], {
    cwd: dir, encoding: 'utf8', timeout: 20_000, env: { PATH: process.env.PATH ?? '', INSTAR_AUTH_TOKEN: 'synthetic-test-key', ...env },
  });
  return { code: run.status, asked: fs.readFileSync(log, 'utf8').split('\n').filter(Boolean), said: run.stderr };
}

describe('the port the Secret Drop helper asks', () => {
  it('a config without a port: 4040, as the server itself', () => {
    const r = names('{"projectName":"made-up"}');
    expect(r).toMatchObject({ code: 0, asked: ['localhost:4040'] });
    expect(r.said).toContain('made_up (length 9)');
    expect(r.said).not.toContain('synthetic');
  });

  it('a config with a port: that one', () => {
    expect(names('{"port":4567}')).toMatchObject({ code: 0, asked: ['localhost:4567'] });
  });

  it('INSTAR_PORT goes first, with and without a port in the config', () => {
    expect(names('{"port":4567}', { INSTAR_PORT: '4999' }).asked).toEqual(['localhost:4999']);
    expect(names('{}', { INSTAR_PORT: '4999' }).asked).toEqual(['localhost:4999']);
  });

  it.each([['missing', null], ['not JSON', '{"port":']])('a config that is %s: no port is guessed and nothing is asked', (_name, config) => {
    const r = names(config);
    expect(r).toMatchObject({ code: 2, asked: [] });
    expect(r.said).toContain('cannot resolve port');
    expect(names(config, { INSTAR_PORT: '4999' })).toMatchObject({ code: 0, asked: ['localhost:4999'] });
  });

  it('an empty port in the config is a mistake to see, not a missing one', () => {
    expect(names('{"port":""}')).toMatchObject({ code: 2, asked: [] });
    expect(names('{"port":0}')).toMatchObject({ code: 2, asked: [] });
  });
});
