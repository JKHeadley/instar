import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { envAllowlistPath, readEnvAllowlist, writeEnvAllowlist } from '../../src/server/projectMomentumChecksRuntime.js';

describe('project environment allowlist (machine-local, names only)', () => {
  it('writes the names with mode 0600 under the state dir, and reads them back', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-env-'));
    writeEnvAllowlist(dir, 'telegram:150870', ['NODE_ENV', 'DATABASE_URL']);
    const p = envAllowlistPath(dir, 'telegram:150870');
    expect(p.startsWith(path.join(dir, 'project-momentum', 'env-allowlists'))).toBe(true);
    expect(path.basename(p)).toMatch(/^[0-9a-f]{32}\.json$/); // a hash of the key: no key can shape the path
    expect(fs.statSync(p).mode & 0o777).toBe(0o600);
    expect(readEnvAllowlist(dir, 'telegram:150870')).toEqual(['NODE_ENV', 'DATABASE_URL']);
  });
  it('a missing or malformed file is an empty list (the strict default)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-env-'));
    expect(readEnvAllowlist(dir, 'telegram:1')).toEqual([]);
    fs.mkdirSync(path.dirname(envAllowlistPath(dir, 'telegram:2')), { recursive: true });
    fs.writeFileSync(envAllowlistPath(dir, 'telegram:2'), '{"not":"a list"}');
    expect(readEnvAllowlist(dir, 'telegram:2')).toEqual([]);
  });
  it('a conversation key cannot escape the directory, and two keys never share a file', () => {
    expect(path.dirname(envAllowlistPath('/s', 'app:../../etc/passwd'))).toBe(path.join('/s', 'project-momentum', 'env-allowlists'));
    expect(envAllowlistPath('/s', 'a:b')).not.toBe(envAllowlistPath('/s', 'a_b'));
  });
});
