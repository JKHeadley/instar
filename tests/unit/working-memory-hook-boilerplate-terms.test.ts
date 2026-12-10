/**
 * The session-start and compaction-recovery hooks send fixed prompt text to
 * GET /context/working-memory. That text must not become query terms: as terms
 * it drove theme scans and full-text searches on the server's main thread on
 * every session start, for words that say nothing about the session.
 */

import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WorkingMemoryAssembler } from '../../src/memory/WorkingMemoryAssembler.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('WorkingMemoryAssembler hook boilerplate', () => {
  it('session-start hook prompt yields the topic number alone', () => {
    const assembler = new WorkingMemoryAssembler({});
    expect(assembler.extractQueryTerms({ prompt: 'topic:154539 session-start' })).toEqual(['154539']);
  });

  it('compaction-recovery hook prompt yields no terms', () => {
    const assembler = new WorkingMemoryAssembler({});
    expect(assembler.extractQueryTerms({ prompt: 'compaction-recovery context-restoration' })).toEqual([]);
  });

  it('keeps content words, including "topic" used as content and a session goal after the prefix', () => {
    const assembler = new WorkingMemoryAssembler({});
    expect(assembler.extractQueryTerms({ prompt: 'topic:154539 rename the telegram topic flood guard' }))
      .toEqual(['154539', 'rename', 'telegram', 'topic', 'flood', 'guard']);
  });

  it('compaction-recovery prompt runs no theme query and no semantic search, and still returns recent activity', () => {
    const digest = {
      id: 'digest-1',
      sessionId: 'test-session',
      sessionName: 'test-worker',
      startedAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      endedAt: new Date().toISOString(),
      summary: 'Fixed the scheduler bug.',
      actions: [],
      entities: [],
      learnings: [],
      significance: 6,
      themes: ['context-restoration'],
      boundarySignal: 'task_complete',
    };
    const semanticMemory = { search: vi.fn(() => []) } as any;
    const episodicMemory = {
      getRecentActivity: vi.fn(() => [digest]),
      getByTheme: vi.fn(() => [digest]),
    } as any;
    const assembler = new WorkingMemoryAssembler({ semanticMemory, episodicMemory });

    const result = assembler.assemble({ prompt: 'compaction-recovery context-restoration' });

    expect(result.queryTerms).toEqual([]);
    expect(episodicMemory.getByTheme).not.toHaveBeenCalled();
    expect(semanticMemory.search).not.toHaveBeenCalled();
    expect(episodicMemory.getRecentActivity).toHaveBeenCalledTimes(1);
    expect(result.context).toContain('Fixed the scheduler bug.');
  });

  it('session-start still surfaces a playbook item whose load trigger is session-start', () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wm-hook-terms-'));
    try {
      fs.mkdirSync(path.join(stateDir, 'playbook'), { recursive: true });
      fs.writeFileSync(path.join(stateDir, 'playbook', 'context-manifest.json'), JSON.stringify({
        items: [{ id: '/lessons/rebuild-after-changes', category: 'lesson', load_triggers: ['session-start'], freshness: new Date().toISOString() }],
      }));
      const assembler = new WorkingMemoryAssembler({ stateDir });
      const result = assembler.assemble({ prompt: 'topic:154539 session-start' });
      expect(result.queryTerms).toEqual(['154539']);
      expect(result.context).toContain('/lessons/rebuild-after-changes');
    } finally {
      SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/working-memory-hook-boilerplate-terms.test.ts' });
    }
  });
});
