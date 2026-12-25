// safe-git-allow: test file — fs.rmSync is for temp directory cleanup in afterEach only.
/**
 * Tests for SemanticMemory corruption auto-recovery.
 *
 * Contract:
 *   1. Opening a corrupt DB does not throw.
 *   2. The corrupt DB is quarantined (renamed to `.corrupt.<ts>`), NOT deleted.
 *   3. A marker file is written so operators can detect the recovery.
 *   4. If a JSONL log is present, the DB is rebuilt from it automatically.
 *   5. If no JSONL is present, the DB starts fresh and does not throw.
 *   6. `-wal` / `-shm` sidecar files are cleaned up so the fresh DB opens clean.
 *   7. A healthy DB is not quarantined.
 *   8. The quarantined file is a real file (not a symlink, not empty).
 *   9. A failed rename leaves the original file in place.
 *  10. Partial corruption (valid SQLite header, bad interior page) is detected.
 *  11. Auto-rebuild is skipped when JSONL exceeds autoRebuildMaxBytes.
 *  12. Skipped-rebuild writes a marker file so monitoring can detect the degraded state.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SemanticMemory } from '../../src/memory/SemanticMemory.js';

interface Setup {
  dir: string;
  dbPath: string;
  jsonlPath: string;
  cleanup: () => void;
}

function makeSetup(): Setup {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'semantic-corruption-'));
  const dbPath = path.join(dir, 'semantic.db');
  const jsonlPath = dbPath.replace(/\.db$/, '.jsonl');
  return {
    dir,
    dbPath,
    jsonlPath,
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

function writeGarbage(dbPath: string): void {
  fs.writeFileSync(dbPath, 'this is definitely not a sqlite database — garbage bytes');
}

async function writePartiallyCorruptDb(dbPath: string): Promise<void> {
  // Create a real SQLite DB with enough rows to populate many data pages, then corrupt
  // interior pages while preserving the header. This simulates the most common real-world
  // failure: torn page from WAL replay or disk error.
  //
  // With 5000 rows of ~300 bytes each (~1.5 MB), data spans ~370 pages (4096 bytes each).
  // Corrupting a full page at offset 32768 (page 9) reliably lands in row data that both
  // integrity_check and probe reads will scan.
  const BetterSqlite3 = (await import('better-sqlite3')).default;
  const db = new BetterSqlite3(dbPath);
  db.pragma('journal_mode = WAL');
  db.exec('CREATE TABLE test (id INTEGER PRIMARY KEY, data TEXT)');
  const insert = db.prepare('INSERT INTO test (data) VALUES (?)');
  const batch = db.transaction(() => {
    for (let i = 0; i < 5000; i++) {
      insert.run(`row-${i}-${'x'.repeat(300)}`);
    }
  });
  batch();
  db.pragma('wal_checkpoint(TRUNCATE)');
  db.close();

  // Overwrite a full page (4096 bytes) deep in the row data region.
  const fd = fs.openSync(dbPath, 'r+');
  const garbage = Buffer.alloc(4096, 0xFF);
  fs.writeSync(fd, garbage, 0, garbage.length, 32768);
  fs.closeSync(fd);
}

function listCorruptArtifacts(dir: string): { corruptFiles: string[]; markerFiles: string[]; skippedRebuildMarkers: string[] } {
  const entries = fs.readdirSync(dir);
  return {
    corruptFiles: entries.filter((f) => f.includes('.corrupt.') && !f.endsWith('.marker.json')),
    markerFiles: entries.filter((f) => f.includes('corrupt-recovery') && f.endsWith('.marker.json')),
    skippedRebuildMarkers: entries.filter((f) => f.includes('skipped-rebuild') && f.endsWith('.marker.json')),
  };
}

describe('SemanticMemory corruption auto-recovery', () => {
  let setup: Setup;
  beforeEach(() => { setup = makeSetup(); });
  afterEach(() => setup.cleanup());

  const store = () => new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
  const fact = (id: string) => ({
    id, type: 'fact' as const, name: id, content: 'Imported ' + id, confidence: 1,
    createdAt: '2026-07-01', lastVerified: '2026-07-01', lastAccessed: '2026-07-01',
    source: 'test', tags: ['sample'], ownerId: 'test-owner', privacyScope: 'private' as const,
  });
  const pair = () => ({
    entities: [fact('first'), fact('second')],
    edges: [{ id: 'link', fromId: 'first', toId: 'second', relation: 'related_to' as const, weight: 1, createdAt: '2026-07-01' }],
  });

  it('restores the actual imported facts and links after damage, without journaling duplicates', async () => {
    const memory = store();
    await memory.open();
    memory.import(pair());
    const original = memory.export();
    const size = fs.statSync(setup.jsonlPath).size;
    memory.import(pair());
    expect(fs.statSync(setup.jsonlPath).size).toBe(size);
    memory.close();
    writeGarbage(setup.dbPath);
    const recovered = store();
    await recovered.open();
    try { expect(recovered.export()).toEqual(original); } finally { recovered.close(); }
  });

  it('fills gaps left by older bulk imports once, before a later recovery', async () => {
    const memory = store();
    await memory.open();
    memory.import(pair());
    memory.close();
    fs.writeFileSync(setup.jsonlPath, '{"action":"import","entitiesImported":2,"edgesImported":1}');
    const old = store();
    await old.open();
    old.close();
    const journal = fs.readFileSync(setup.jsonlPath, 'utf8');
    expect(journal).toContain('"first"');
    expect(journal).toContain('"link"');
    await old.open();
    old.close();
    expect(fs.readFileSync(setup.jsonlPath, 'utf8')).toBe(journal);
  });

  it('separates an unterminated final record and never brings back erased imports', async () => {
    const memory = store();
    await memory.open();
    const native = memory.remember({ ...fact('native'), ownerId: 'someone-else' });
    fs.writeFileSync(setup.jsonlPath, fs.readFileSync(setup.jsonlPath, 'utf8').trimEnd());
    memory.import(pair());
    expect(fs.readFileSync(setup.jsonlPath, 'utf8').trim().split('\n').map(line => JSON.parse(line).action))
      .toEqual(['remember', 'remember', 'remember', 'connect']);
    expect(memory.deleteEntitiesByUser('test-owner')).toBe(2);
    memory.close();
    writeGarbage(setup.dbPath);
    const recovered = store();
    await recovered.open();
    try {
      expect(recovered.recall(native)).not.toBeNull();
      expect(recovered.recall('first')).toBeNull();
      expect(recovered.stats().totalEdges).toBe(0);
    } finally { recovered.close(); }
  });

  it('rolls back the bulk import when its journal cannot be written', async () => {
    const memory = store();
    await memory.open();
    const append = vi.spyOn(fs, 'appendFileSync').mockImplementation(() => { throw new Error('journal unavailable'); });
    try {
      expect(() => memory.import(pair())).toThrow(/journal unavailable/);
      expect(memory.export()).toEqual({ entities: [], edges: [] });
    } finally { append.mockRestore(); memory.close(); }
  });

  it('refuses a missing, malformed, or incomplete journal without changing the existing graph', async () => {
    const memory = store();
    await memory.open();
    try {
      memory.import(pair());
      const before = memory.export();
      const file = path.join(setup.dir, 'short.jsonl');
      expect(() => memory.rebuild(file)).toThrow(/journal/i);
      const entities = pair().entities.map(entity => JSON.stringify({ action: 'remember', entity }));
      for (const lines of [['{'], [entities[0]], entities, [...entities, JSON.stringify({action:'forget',entityId:'first'})]]) {
        fs.writeFileSync(file, lines.join('\n'));
        expect(() => memory.rebuild(file)).toThrow(/journal/i);
        expect(memory.export()).toEqual(before);
      }
      memory.rebuild();
      expect(memory.export()).toEqual(before);
    } finally { memory.close(); }
  });

  it('restores a new fact when a relationship already exists under a different ID', async () => {
    const memory = store();
    await memory.open();
    try {
      memory.import(pair());
      const file = path.join(setup.dir, 'other.jsonl');
      const records = [
        ...[...pair().entities, fact('new')].map(entity => ({ action: 'remember', entity })),
        { action: 'connect', edge: { ...pair().edges[0], id: 'elsewhere' } },
      ];
      fs.writeFileSync(file, records.map(record => JSON.stringify(record)).join('\n'));
      expect(memory.importFromJsonl(file)).toMatchObject({ entities: 1, edges: 0 });
      expect(memory.recall('new')).not.toBeNull();
      expect(memory.export().edges.map(edge => edge.id)).toEqual(['link']);
    } finally { memory.close(); }
  });

  it('keeps the original damaged file when quarantine fails', async () => {
    writeGarbage(setup.dbPath);
    const before = fs.readFileSync(setup.dbPath);
    const rename = vi.spyOn(fs, 'renameSync').mockImplementation(() => { throw new Error('rename refused'); });
    try {
      await expect(store().open()).rejects.toThrow(/rename refused/);
      expect(fs.readFileSync(setup.dbPath)).toEqual(before);
    } finally { rename.mockRestore(); }
  });

  it('opens a corrupt DB without throwing', async () => {
    writeGarbage(setup.dbPath);
    const mem = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await expect(mem.open()).resolves.not.toThrow();
    mem.close();
  });

  it('quarantines the corrupt DB instead of deleting it (forensic preservation)', async () => {
    writeGarbage(setup.dbPath);
    const mem = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await mem.open();
    mem.close();

    const { corruptFiles } = listCorruptArtifacts(setup.dir);
    expect(corruptFiles.length).toBeGreaterThanOrEqual(1);

    // Quarantined file is a real, non-empty file whose contents match the original garbage
    const quarantinedPath = path.join(setup.dir, corruptFiles[0]);
    expect(fs.statSync(quarantinedPath).size).toBeGreaterThan(0);
    expect(fs.readFileSync(quarantinedPath, 'utf-8')).toContain('garbage bytes');
  });

  it('writes a recovery marker file with metadata operators can consume', async () => {
    writeGarbage(setup.dbPath);
    const mem = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await mem.open();
    mem.close();

    const { markerFiles } = listCorruptArtifacts(setup.dir);
    expect(markerFiles.length).toBe(1);

    const marker = JSON.parse(fs.readFileSync(path.join(setup.dir, markerFiles[0]), 'utf-8'));
    expect(marker.event).toBe('semantic_memory.auto_recovery');
    expect(marker.dbPath).toBe(setup.dbPath);
    expect(marker.quarantinedTo).toMatch(/\.corrupt\./);
    expect(typeof marker.reason).toBe('string');
    expect(marker.reason.length).toBeGreaterThan(0);
    expect(typeof marker.timestamp).toBe('string');
    // Marker timestamp is a valid ISO date
    expect(() => new Date(marker.timestamp).toISOString()).not.toThrow();
  });

  it('cleans up -wal and -shm sidecar files so the fresh DB opens cleanly', async () => {
    writeGarbage(setup.dbPath);
    fs.writeFileSync(setup.dbPath + '-wal', 'stale wal');
    fs.writeFileSync(setup.dbPath + '-shm', 'stale shm');

    const mem = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await mem.open();
    mem.close();

    // The stale WAL/SHM we planted must be gone — quarantineCorruptDb always removes them.
    // If fresh ones were created by the new DB, they won't contain the planted content.
    const walAfter = setup.dbPath + '-wal';
    const shmAfter = setup.dbPath + '-shm';
    const walContent = fs.existsSync(walAfter) ? fs.readFileSync(walAfter, 'utf-8') : null;
    const shmContent = fs.existsSync(shmAfter) ? fs.readFileSync(shmAfter, 'utf-8') : null;
    expect(walContent).not.toBe('stale wal');
    expect(shmContent).not.toBe('stale shm');
  });

  it('rebuilds automatically from the JSONL log when one is present', async () => {
    // Seed: create a real DB, remember some entities, close.
    const seed = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await seed.open();
    const nowIso = new Date().toISOString();
    seed.remember({ type: 'concept', name: 'Alpha', content: 'seed alpha', confidence: 0.9, lastVerified: nowIso, source: 'test', tags: [] });
    seed.remember({ type: 'concept', name: 'Beta', content: 'seed beta', confidence: 0.9, lastVerified: nowIso, source: 'test', tags: [] });
    seed.close();

    // Verify JSONL exists
    expect(fs.existsSync(setup.jsonlPath)).toBe(true);

    // Corrupt the DB
    writeGarbage(setup.dbPath);

    // Reopen — should auto-recover from JSONL
    const recovered = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await recovered.open();

    const alpha = recovered.search('Alpha');
    const beta = recovered.search('Beta');
    expect(alpha.some((r) => r.name === 'Alpha')).toBe(true);
    expect(beta.some((r) => r.name === 'Beta')).toBe(true);
    recovered.close();
  });

  it('does not throw when no JSONL log exists — starts fresh', async () => {
    writeGarbage(setup.dbPath);
    // Explicitly no JSONL
    expect(fs.existsSync(setup.jsonlPath)).toBe(false);

    const mem = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await expect(mem.open()).resolves.not.toThrow();

    // Fresh DB — zero entities
    expect(mem.search('anything')).toEqual([]);
    mem.close();
  });

  it('does not quarantine a healthy DB', async () => {
    // Open + close cleanly to create a real DB
    const mem1 = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await mem1.open();
    mem1.remember({ type: 'concept', name: 'Healthy', content: 'ok', confidence: 0.9, lastVerified: new Date().toISOString(), source: 'test', tags: [] });
    mem1.close();

    // Reopen — should NOT trigger quarantine
    const mem2 = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await mem2.open();
    mem2.close();

    const { corruptFiles, markerFiles } = listCorruptArtifacts(setup.dir);
    expect(corruptFiles).toEqual([]);
    expect(markerFiles).toEqual([]);
  });

  it('handles a severely corrupt DB where the pragma itself throws', async () => {
    // An empty-but-existing file of size > 0 with no SQLite header
    fs.writeFileSync(setup.dbPath, Buffer.from([0x00, 0x01, 0x02, 0x03, 0x04])); // 5 bytes of nothing

    const mem = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await expect(mem.open()).resolves.not.toThrow();
    mem.close();

    // Marker should still be written — we caught the pragma throw path
    const { markerFiles } = listCorruptArtifacts(setup.dir);
    expect(markerFiles.length).toBe(1);
    const marker = JSON.parse(fs.readFileSync(path.join(setup.dir, markerFiles[0]), 'utf-8'));
    expect(marker.reason).toMatch(/pragma threw/);
  });

  it('detects partial corruption (valid header, bad interior page)', async () => {
    await writePartiallyCorruptDb(setup.dbPath);
    // Verify the file has a valid SQLite header (first 16 bytes: "SQLite format 3\0")
    const header = Buffer.alloc(16);
    const fd = fs.openSync(setup.dbPath, 'r');
    fs.readSync(fd, header, 0, 16, 0);
    fs.closeSync(fd);
    expect(header.toString('utf-8', 0, 15)).toBe('SQLite format 3');

    const mem = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await expect(mem.open()).resolves.not.toThrow();
    mem.close();

    const { corruptFiles, markerFiles } = listCorruptArtifacts(setup.dir);
    expect(corruptFiles.length).toBeGreaterThanOrEqual(1);
    expect(markerFiles.length).toBe(1);
    const marker = JSON.parse(fs.readFileSync(path.join(setup.dir, markerFiles[0]), 'utf-8'));
    // May be caught by integrity_check, pragma throw, or the secondary probe read
    expect(marker.reason).toMatch(/integrity_check|probe read failed|pragma threw/);
  });

  it('salvages records around a broken line and a torn final line after damage', async () => {
    const record = (id: string) => JSON.stringify({ action: 'remember', entity: fact(id) });
    fs.writeFileSync(setup.jsonlPath, [record('before'), '{broken', record('after'), '{"action":'].join('\n'));
    writeGarbage(setup.dbPath);
    const mem = store();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await mem.open();
      expect(mem.stats().totalEntities).toBe(2);
      expect(mem.search('Imported').length).toBe(2);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('skipped 2 unreadable'));
    } finally { warn.mockRestore(); mem.close(); }
  });

  it('lets a timer run after the first batch and before the next batch', async () => {
    // Keep the fixture within a single stream chunk, so a disk read cannot
    // accidentally supply the yield this test is meant to protect.
    const lines = Array(513).fill('{"action":"import"}');
    lines[0] = JSON.stringify({ action: 'remember', entity: fact('first') });
    lines[512] = JSON.stringify({ action: 'remember', entity: fact('last') });
    fs.writeFileSync(setup.jsonlPath, lines.join('\n'));
    writeGarbage(setup.dbPath);
    const mem = store();
    let fired = false;
    let ranBetween = false;
    let calls = 0;
    const replay = (mem as any).replay.bind(mem);
    vi.spyOn(mem as any, 'replay').mockImplementation((...args: unknown[]) => {
      if (++calls === 1) setImmediate(() => { fired = true; });
      if (calls === 2) ranBetween = fired;
      return replay(...args);
    });
    try {
      await mem.open();
      expect(ranBetween).toBe(true);
      expect(mem.stats().totalEntities).toBe(2);
    } finally { mem.close(); }
  });

  it('rolls back a stop after a batch and resumes on the next open without exposing partial rows', async () => {
    const records = Array.from({ length: 513 }, (_, i) => JSON.stringify({ action: 'remember', entity: fact(String(i)) }));
    fs.writeFileSync(setup.jsonlPath, records.join('\n'));
    writeGarbage(setup.dbPath);
    const mem = store();
    const other = store();
    const replay = (mem as any).replay.bind(mem);
    let opened: Promise<void> | undefined;
    let writeError: unknown;
    vi.spyOn(mem as any, 'replay').mockImplementationOnce((...args: unknown[]) => {
      const result = replay(...args);
      opened = other.open();
      opened!.catch(() => {});
      try { mem.import(pair()); } catch (error) { writeError = error; }
      mem.close();
      return result;
    });
    try {
      await expect(mem.open()).rejects.toThrow();
      expect(String(writeError)).toContain('recovery is still running');
      await expect(opened).rejects.toThrow('recovery is still running');
      const Database = (await import('better-sqlite3')).default;
      const check = new Database(setup.dbPath, { readonly: true });
      try {
        expect(check.prepare('SELECT COUNT(*) FROM entities').pluck().get()).toBe(0);
        expect(check.pragma('user_version', { simple: true })).toBe(-1);
      } finally { check.close(); }
      await other.open();
      expect(other.stats().totalEntities).toBe(513);
      expect(other.search('Imported').length).toBeGreaterThan(0);
      expect(other.recall('512')).toBeTruthy();
      expect(other.recall('first')).toBeNull();
    } finally { mem.close(); other.close(); }
  });

  it.each([799, 800, 1001])('warns once from 80 percent on a healthy journal starting at %i bytes', async (size) => {
    fs.writeFileSync(setup.jsonlPath, ' '.repeat(size - 1) + '\n');
    const mem = new SemanticMemory({
      dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90,
      staleThreshold: 0.2, autoRebuildMaxBytes: 1000,
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const warnings = () => warn.mock.calls.filter(([line]) => String(line).includes('automatic recovery limit'));
    try {
      await mem.open();
      expect(warnings()).toHaveLength(size < 800 ? 0 : 1);
      for (const name of ['first', 'second']) {
        mem.remember({ type: 'fact', name, content: 'Test fact', confidence: 1,
          lastVerified: new Date().toISOString(), source: 'test', tags: [] });
      }
      expect(warnings()).toHaveLength(1);
      expect(warnings()[0][0]).toContain('{"full":false}');
      expect(mem.stats().totalEntities).toBe(2);
    } finally {
      warn.mockRestore();
      mem.close();
    }
  });

  it('uses the recovery budget for the early warning when no limit is configured', async () => {
    // Sparse files let the real size check run without parsing a huge fixture.
    const threshold = 200 * 1024 * 1024 * 0.8;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      for (const size of [Math.ceil(threshold) - 1, Math.ceil(threshold)]) {
        fs.writeFileSync(setup.jsonlPath, '');
        fs.truncateSync(setup.jsonlPath, size);
        const mem = new SemanticMemory({ dbPath: setup.dbPath,
          decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
        try {
          await mem.open();
          expect(warn.mock.calls.some(([line]) => String(line).includes('automatic recovery limit')))
            .toBe(size >= threshold);
        } finally { mem.close(); }
      }
    } finally { warn.mockRestore(); }
  });

  it('skips auto-rebuild when JSONL exceeds autoRebuildMaxBytes', async () => {
    // Seed: create entities so JSONL has content
    const seed = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await seed.open();
    const nowIso = new Date().toISOString();
    seed.remember({ type: 'concept', name: 'Alpha', content: 'seed alpha', confidence: 0.9, lastVerified: nowIso, source: 'test', tags: [] });
    seed.close();

    // Corrupt the DB
    writeGarbage(setup.dbPath);

    // Reopen with a tiny max — should skip rebuild
    const recovered = new SemanticMemory({
      dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2,
      autoRebuildMaxBytes: 1,
    });
    await recovered.open();

    // DB should be empty — rebuild was skipped
    expect(recovered.search('Alpha')).toEqual([]);
    recovered.close();
  });

  it('writes a skipped-rebuild marker when JSONL exceeds autoRebuildMaxBytes', async () => {
    // Seed a DB with entities so JSONL exists
    const seed = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await seed.open();
    const nowIso = new Date().toISOString();
    seed.remember({ type: 'concept', name: 'Big', content: 'lots of data', confidence: 0.9, lastVerified: nowIso, source: 'test', tags: [] });
    seed.close();

    writeGarbage(setup.dbPath);

    const recovered = new SemanticMemory({
      dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2,
      autoRebuildMaxBytes: 1,
    });
    await recovered.open();
    recovered.close();

    const { skippedRebuildMarkers } = listCorruptArtifacts(setup.dir);
    expect(skippedRebuildMarkers.length).toBe(1);

    const marker = JSON.parse(fs.readFileSync(path.join(setup.dir, skippedRebuildMarkers[0]), 'utf-8'));
    expect(marker.event).toBe('semantic_memory.skipped_rebuild');
    expect(marker.jsonlSizeBytes).toBeGreaterThan(1);
    expect(marker.maxAllowedBytes).toBe(1);
    expect(typeof marker.action).toBe('string');
  });

  it('subsequent opens of the fresh DB remain stable (no lingering _needsRebuild state)', async () => {
    writeGarbage(setup.dbPath);
    const mem1 = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await mem1.open();
    mem1.close();

    // Second open on the now-healthy DB — should not re-quarantine, should not emit a new marker
    const beforeSecond = listCorruptArtifacts(setup.dir);

    const mem2 = new SemanticMemory({ dbPath: setup.dbPath, decayHalfLifeDays: 30, lessonDecayHalfLifeDays: 90, staleThreshold: 0.2 });
    await mem2.open();
    mem2.close();

    const afterSecond = listCorruptArtifacts(setup.dir);
    expect(afterSecond.markerFiles.length).toBe(beforeSecond.markerFiles.length);
    expect(afterSecond.corruptFiles.length).toBe(beforeSecond.corruptFiles.length);
  });
});
