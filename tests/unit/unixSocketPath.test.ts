import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  UNIX_SOCKET_PATH_MAX_BYTES,
  ensureUnixSocketDir,
  unixSocketPath,
  unixSocketShortDir,
} from '../../src/core/unixSocketPath.js';

const OP = 'tests/unit/unixSocketPath.test.ts';
const made: string[] = [];
function tmp(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync('/tmp'), prefix));
  made.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of made.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: OP });
});

describe('unixSocketPath', () => {
  it('keeps the plain path when it fits', () => {
    expect(unixSocketPath('/srv/agent/.instar', 'listener.sock', { platform: 'darwin' })).toBe('/srv/agent/.instar/listener.sock');
  });

  it('keeps a path of exactly the limit and moves one byte over it', () => {
    const name = 'x.sock';
    const fits = '/' + 'a'.repeat(UNIX_SOCKET_PATH_MAX_BYTES - name.length - 2);
    expect(Buffer.byteLength(path.join(fits, name))).toBe(UNIX_SOCKET_PATH_MAX_BYTES);
    expect(unixSocketPath(fits, name, { platform: 'darwin' })).toBe(path.join(fits, name));
    const over = fits + 'a';
    const moved = unixSocketPath(over, name, { shortRoot: '/tmp', uid: 501, platform: 'darwin' });
    expect(moved.startsWith('/tmp/instar-501/')).toBe(true);
    expect(moved.endsWith('-x.sock')).toBe(true);
  });

  it('gives server and client the same short address, and different dirs different ones', () => {
    const deep = '/Users/someone/' + 'nested/'.repeat(14) + '.instar';
    const a = unixSocketPath(deep, 'listener.sock', { shortRoot: '/tmp', uid: 7 });
    expect(unixSocketPath(deep, 'listener.sock', { shortRoot: '/tmp', uid: 7 })).toBe(a);
    expect(unixSocketPath(deep + '2', 'listener.sock', { shortRoot: '/tmp', uid: 7 })).not.toBe(a);
    expect(unixSocketPath(deep, 'origin-notice.sock', { shortRoot: '/tmp', uid: 7 })).not.toBe(a);
    expect(Buffer.byteLength(a)).toBeLessThanOrEqual(UNIX_SOCKET_PATH_MAX_BYTES);
  });

  it('counts bytes, not characters', () => {
    const name = 'n.sock';
    const dir = '/' + 'é'.repeat(50); // 101 bytes, 51 characters; with '/n.sock' 108 bytes, 58 characters
    expect(unixSocketPath(dir, name, { shortRoot: '/tmp', uid: 1, platform: 'linux' }).startsWith('/tmp/instar-1/')).toBe(true);
  });

  it('drops an over-long name to hash plus extension, and throws when even that cannot fit', () => {
    const longName = 'n'.repeat(90) + '.sock';
    const dir = '/' + 'a'.repeat(20); // full path 117 bytes; short form 31 + 95 = 126; fallback 35
    const p = unixSocketPath(dir, longName, { shortRoot: '/tmp', uid: 1, platform: 'darwin' });
    expect(p).toMatch(/^\/tmp\/instar-1\/[0-9a-f]{16}\.sock$/);
    expect(() => unixSocketPath(dir, longName, { shortRoot: '/' + 'r'.repeat(100), uid: 1, platform: 'darwin' })).toThrow(/cannot fit/);
  });

  it('uses 107 bytes on Linux and 103 elsewhere', () => {
    const dir = '/' + 'b'.repeat(98); // with '/l.sock' 106 bytes
    expect(unixSocketPath(dir, 'l.sock', { platform: 'linux', shortRoot: '/tmp', uid: 1 })).toBe(path.join(dir, 'l.sock'));
    expect(unixSocketPath(dir, 'l.sock', { platform: 'darwin', shortRoot: '/tmp', uid: 1 }).startsWith('/tmp/instar-1/')).toBe(true);
  });

  it('gives a symlinked spelling of the same folder the same short address', () => {
    const root = tmp('us-');
    const real = path.join(root, 'r'.repeat(110));
    fs.mkdirSync(real);
    const link = path.join(root, 'link');
    fs.symlinkSync(real, link);
    const opts = { shortRoot: '/tmp', uid: 1, platform: 'darwin' as const };
    expect(unixSocketPath(link, 'listener.sock', opts)).toBe(unixSocketPath(real, 'listener.sock', opts));
  });

  it('returns the plain join on Windows', () => {
    const deep = '/x/' + 'y'.repeat(200);
    expect(unixSocketPath(deep, 'l.sock', { platform: 'win32' })).toBe(path.join(deep, 'l.sock'));
  });
});

describe('ensureUnixSocketDir', () => {
  const uid = typeof process.getuid === 'function' ? process.getuid() : 0;

  it('creates the short folder 0700 and a real socket can listen at a moved path', async () => {
    const root = tmp('us-');
    const deep = path.join(root, 'd'.repeat(120));
    const socketPath = unixSocketPath(deep, 'listener.sock', { shortRoot: root, uid });
    expect(path.dirname(socketPath)).toBe(unixSocketShortDir({ shortRoot: root, uid }));
    ensureUnixSocketDir(socketPath, { shortRoot: root, uid });
    expect(fs.statSync(path.dirname(socketPath)).mode & 0o777).toBe(0o700);
    const server = net.createServer();
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(socketPath, resolve); });
    await new Promise<void>(resolve => server.close(() => resolve()));
  });

  it('refuses a short folder open to others, a symlink, or one owned by another uid', () => {
    const root = tmp('us-');
    const dir = unixSocketShortDir({ shortRoot: root, uid });
    const sock = path.join(dir, 'a.sock');
    fs.mkdirSync(dir, { mode: 0o700 });
    fs.chmodSync(dir, 0o755);
    expect(() => ensureUnixSocketDir(sock, { shortRoot: root, uid })).toThrow(/open to other users/);
    fs.chmodSync(dir, 0o700);
    // The folder name carries the uid, so plant the other uid's folder ourselves (owned by us).
    const otherDir = unixSocketShortDir({ shortRoot: root, uid: uid + 1 });
    fs.mkdirSync(otherDir, { mode: 0o700 });
    expect(() => ensureUnixSocketDir(path.join(otherDir, 'a.sock'), { shortRoot: root, uid: uid + 1 })).toThrow(/belongs to uid/);

    const root2 = tmp('us-');
    const target = tmp('us-target-');
    fs.symlinkSync(target, unixSocketShortDir({ shortRoot: root2, uid }));
    expect(() => ensureUnixSocketDir(path.join(unixSocketShortDir({ shortRoot: root2, uid }), 'b.sock'), { shortRoot: root2, uid }))
      .toThrow(/not a plain directory/);
  });

  it('only makes the expected parent for a plain path', () => {
    const root = tmp('us-');
    const sock = path.join(root, 'state', 'listener.sock');
    ensureUnixSocketDir(sock, { shortRoot: path.join(root, 'elsewhere'), uid });
    expect(fs.statSync(path.join(root, 'state')).isDirectory()).toBe(true);
    expect(fs.existsSync(path.join(root, 'elsewhere'))).toBe(false);
  });
});

