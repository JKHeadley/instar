// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Harm: MEMORY.md is loaded at every session start and compaction recovery.
 * Session-digest entities (source `session:<id>`, flat 0.7 confidence) filled
 * all 200 slots with one day's stale queue/PR status. These tests pin that
 * digests stay out of the export by default, and that an all-filtered store
 * still overwrites the old generated file but never a hand-curated one.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MemoryExporter } from '../../src/memory/MemoryExporter.js';
import type { SemanticMemory } from '../../src/memory/SemanticMemory.js';

const now = new Date().toISOString();
function entity(name: string, source: string, confidence = 0.7) {
  return {
    id: name, type: 'decision', name, content: `${name} content`, confidence,
    createdAt: now, lastVerified: now, lastAccessed: now, source, tags: [],
  };
}
function fakeMemory(entities: unknown[]): SemanticMemory {
  return { export: () => ({ entities, edges: [] }) } as unknown as SemanticMemory;
}
function cleanup(dir: string) {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/MemoryExporter-session-digests.test.ts' });
}

describe('MemoryExporter session-digest exclusion', () => {
  it('excludes session-digest entities by default and keeps others', () => {
    const md = new MemoryExporter({
      semanticMemory: fakeMemory([
        entity('PR #4433 queued', 'session:abc'),
        entity('Durable rule', 'MEMORY.md'),
      ]),
    }).generate();
    expect(md.entityCount).toBe(1);
    expect(md.markdown).toContain('Durable rule');
    expect(md.markdown).not.toContain('PR #4433 queued');
  });

  it('includes session-digest entities when explicitly asked', () => {
    const md = new MemoryExporter({
      semanticMemory: fakeMemory([entity('PR #4433 queued', 'session:abc')]),
      includeSessionDigests: true,
    }).generate();
    expect(md.entityCount).toBe(1);
    expect(md.markdown).toContain('PR #4433 queued');
  });

  it('overwrites a stale generated file when every stored entity was filtered out', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'memexp-'));
    const file = path.join(dir, 'MEMORY.md');
    fs.writeFileSync(file, '#### PR #4433 queued\nstale\n*Auto-generated from SemanticMemory (1 entities across 1 domains).*');
    new MemoryExporter({
      semanticMemory: fakeMemory([entity('PR #4433 queued', 'session:abc')]),
    }).write(file);
    expect(fs.readFileSync(file, 'utf-8')).not.toContain('PR #4433 queued');
    cleanup(dir);
  });

  it('never overwrites a hand-curated file when every stored entity was filtered out', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'memexp-'));
    const file = path.join(dir, 'MEMORY.md');
    fs.writeFileSync(file, 'hand-curated');
    new MemoryExporter({
      semanticMemory: fakeMemory([entity('PR #4433 queued', 'session:abc')]),
    }).write(file);
    expect(fs.readFileSync(file, 'utf-8')).toBe('hand-curated');
    cleanup(dir);
  });

  it('still never overwrites a file when the store itself is empty', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'memexp-'));
    const file = path.join(dir, 'MEMORY.md');
    fs.writeFileSync(file, 'hand-curated');
    new MemoryExporter({ semanticMemory: fakeMemory([]) }).write(file);
    expect(fs.readFileSync(file, 'utf-8')).toBe('hand-curated');
    cleanup(dir);
  });
});
