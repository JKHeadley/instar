import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ensureGraphLocalDirectory } from '../../src/core/GraphLocalFiles.js';

const roots: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/graph-local-directory-flush' });
});

function fixture() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'graph-local-dir-')));
  roots.push(root);
  // An old timestamp, so that a later entry changes it on every filesystem.
  const settle = (...directories: string[]) => { for (const directory of directories) fs.utimesSync(directory, 946684800, 946684800); };
  return { root, graph: path.join(root, 'conversation-graph'), leaf: path.join(root, 'conversation-graph', 'peer-frontier'), settle };
}

describe('ensureGraphLocalDirectory flushes', () => {
  it('flushes the parent of every folder it creates', () => {
    const { root, leaf } = fixture();
    const flush = vi.spyOn(fs, 'fsyncSync');
    ensureGraphLocalDirectory(root, leaf);
    expect(fs.statSync(leaf).isDirectory()).toBe(true);
    expect(flush).toHaveBeenCalledTimes(2);
  });

  it('does not flush again while the folders stand unchanged', () => {
    const { root, graph, leaf, settle } = fixture();
    ensureGraphLocalDirectory(root, leaf);
    settle(root, graph);
    ensureGraphLocalDirectory(root, leaf);
    const flush = vi.spyOn(fs, 'fsyncSync');
    for (let call = 0; call < 20; call++) ensureGraphLocalDirectory(root, leaf);
    expect(flush).not.toHaveBeenCalled();
  });

  it('flushes a folder that existed before this process looked at it', () => {
    const { root, leaf } = fixture();
    fs.mkdirSync(leaf, { recursive: true });
    const flush = vi.spyOn(fs, 'fsyncSync');
    ensureGraphLocalDirectory(root, leaf);
    expect(flush).toHaveBeenCalledTimes(2);
  });

  it('flushes again when a parent got a new entry, and only that parent', () => {
    const { root, graph, leaf, settle } = fixture();
    ensureGraphLocalDirectory(root, leaf);
    settle(root, graph);
    ensureGraphLocalDirectory(root, leaf);
    fs.writeFileSync(path.join(graph, 'new-entry'), 'x');
    const flush = vi.spyOn(fs, 'fsyncSync');
    ensureGraphLocalDirectory(root, leaf);
    expect(flush).toHaveBeenCalledTimes(1);
  });

  it('creates and flushes a folder again after it was removed', () => {
    const { root, leaf } = fixture();
    ensureGraphLocalDirectory(root, leaf);
    SafeFsExecutor.safeRmSync(leaf, { recursive: true, operation: 'tests/unit/graph-local-directory-flush' });
    const flush = vi.spyOn(fs, 'fsyncSync');
    ensureGraphLocalDirectory(root, leaf);
    expect(fs.statSync(leaf).isDirectory()).toBe(true);
    expect(flush).toHaveBeenCalled();
  });

  it('a failed flush is tried again by the next call', () => {
    const { root, leaf } = fixture();
    const flush = vi.spyOn(fs, 'fsyncSync').mockImplementationOnce(() => { throw new Error('flush failed'); });
    expect(() => ensureGraphLocalDirectory(root, leaf)).toThrow('flush failed');
    ensureGraphLocalDirectory(root, leaf);
    expect(flush).toHaveBeenCalledTimes(3);
  });
});
