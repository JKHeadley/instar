import fs from 'node:fs';
import path from 'node:path';
import { expect, it, vi } from 'vitest';
import { createRouteStateRoot, routeStateDir } from '../helpers/routeStateDir.js';

it('keeps one private state root for the duration of a test', () => {
  const dir = routeStateDir();
  expect(routeStateDir()).toBe(dir);
  expect(path.basename(dir)).toMatch(/^instar-route-state-[A-Za-z0-9]{6}$/);
  fs.mkdirSync(path.join(dir, 'state', 'goal-realignment'), { recursive: true });
});

it('removes only its own root and can be closed twice', () => {
  const first = createRouteStateRoot();
  const second = createRouteStateRoot();
  try {
    expect(first.dir).not.toBe(second.dir);
    fs.writeFileSync(path.join(second.dir, 'sentinel'), 'keep');
    first.close();
    first.close();
    expect(fs.existsSync(first.dir)).toBe(false);
    expect(fs.readFileSync(path.join(second.dir, 'sentinel'), 'utf8')).toBe('keep');
  } finally { first.close(); second.close(); }
});

it('leaves a replacement inode alone', () => {
  const root = createRouteStateRoot();
  const other = createRouteStateRoot();
  const moved = path.join(other.dir, 'saved');
  try {
    fs.renameSync(root.dir, moved);
    fs.mkdirSync(root.dir);
    expect(() => root.close()).toThrow('displaced');
    expect(fs.existsSync(root.dir)).toBe(true);
    fs.renameSync(root.dir, path.join(other.dir, 'replacement'));
    fs.renameSync(moved, root.dir);
  } finally { root.close(); other.close(); }
});

it.skipIf(process.platform === 'win32')('rejects a symlink and leaves its target alone', () => {
  const root = createRouteStateRoot();
  const other = createRouteStateRoot();
  const moved = path.join(other.dir, 'saved');
  try {
    fs.renameSync(root.dir, moved);
    fs.symlinkSync(other.dir, root.dir, 'dir');
    expect(() => root.close()).toThrow('displaced');
    expect(fs.lstatSync(root.dir).isSymbolicLink()).toBe(true);
    fs.renameSync(root.dir, path.join(other.dir, 'link'));
    fs.renameSync(moved, root.dir);
  } finally { root.close(); other.close(); }
});

it.skipIf(!process.getuid)('refuses cleanup by another uid', () => {
  const root = createRouteStateRoot();
  const uid = process.getuid!();
  const readUid = vi.spyOn(process as { getuid(): number }, 'getuid').mockReturnValue(uid + 1);
  try {
    expect(() => root.close()).toThrow('displaced');
    expect(fs.existsSync(root.dir)).toBe(true);
  } finally { readUid.mockRestore(); root.close(); }
});
