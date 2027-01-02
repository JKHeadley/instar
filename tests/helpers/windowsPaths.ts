import fs from 'node:fs';
import path from 'node:path';
import { vi } from 'vitest';

/**
 * Runs `body` with the path rules of Windows over the real disk of this computer: the path functions
 * answer with a backslash, resolved paths come back with one, and the disk takes both signs, as Windows does.
 * Everything is put back at the end. It stands in for the path rules only, not for a Windows computer.
 */
export async function withWindowsPaths<T>(body: () => Promise<T>): Promise<T> {
  const { sep, resolve, join } = path;
  const fold = (p: unknown) => (typeof p === 'string' ? p.replaceAll('\\', '/') : p) as string;
  const disk = fs.promises as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
  const spies: Array<{ mockRestore(): void }> = [
    vi.spyOn(path, 'normalize').mockImplementation(path.win32.normalize),
    vi.spyOn(path, 'relative').mockImplementation(path.win32.relative),
    vi.spyOn(path, 'isAbsolute').mockImplementation(path.win32.isAbsolute),
    vi.spyOn(path, 'basename').mockImplementation(path.win32.basename),
    vi.spyOn(path, 'resolve').mockImplementation((...p) => resolve(...p.map(fold))),
    vi.spyOn(path, 'join').mockImplementation((...p) => (p[0]?.startsWith('/') ? join(...p) : path.win32.join(...p))),
  ];
  for (const name of ['lstat', 'stat', 'readdir', 'open', 'realpath']) {
    const real = disk[name].bind(fs.promises);
    spies.push(vi.spyOn(disk, name).mockImplementation(async (p, ...rest) => {
      const answer = await real(fold(p), ...rest);
      return name === 'realpath' ? String(answer).replaceAll('/', '\\') : answer;
    }));
  }
  Object.assign(path, { sep: path.win32.sep });
  try {
    return await body();
  } finally {
    Object.assign(path, { sep });
    for (const spy of spies) spy.mockRestore();
  }
}
