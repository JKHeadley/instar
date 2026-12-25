/**
 * GET /context/working-memory looks at the episode folders in the background.
 *
 * The answer is put together synchronously. On an agent with 879 session folders the first look at
 * each of them waited for the disk and held the whole server for 1.0 to 5.2 s, twelve times on
 * 24 Dec 2026. These pin, through the real route, that every folder is looked at in the background
 * before the main thread asks for it, and that the answer stays the same.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { EpisodicMemory } from '../../src/memory/EpisodicMemory.js';
import type { ActivityDigest } from '../../src/memory/EpisodicMemory.js';
import { WorkingMemoryAssembler } from '../../src/memory/WorkingMemoryAssembler.js';
import { createTempProject, createMockSessionManager } from '../helpers/setup.js';
import type { TempProject } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';

const TOKEN = 'background-look-test-token';
const FOLDERS = 40;
const RECENT = 35;

describe('GET /context/working-memory looks at the episode folders in the background', () => {
  let project: TempProject;
  let memory: EpisodicMemory;
  let activities: string;

  const digest = (session: string, minutesAgo: number): Omit<ActivityDigest, 'id'> => ({
    sessionId: session, sessionName: session, summary: `work of ${session}`,
    startedAt: new Date(Date.now() - (minutesAgo + 1) * 60_000).toISOString(),
    endedAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    actions: [], entities: [], learnings: [], significance: 5, themes: ['testing'], boundarySignal: 'task_complete',
  });
  const inActivities = (p: unknown): boolean => String(p).startsWith(activities + path.sep);
  const ask = () => {
    const server = new AgentServer({
      config: { projectName: 'look', agentName: 'look', projectDir: project.dir, stateDir: project.stateDir, port: 0, authToken: TOKEN } as InstarConfig,
      sessionManager: createMockSessionManager() as never,
      state: project.state,
      workingMemory: new WorkingMemoryAssembler({ episodicMemory: memory }),
    });
    return request(server.getApp()).get('/context/working-memory').set({ Authorization: `Bearer ${TOKEN}` });
  };

  beforeEach(() => {
    project = createTempProject();
    fs.writeFileSync(path.join(project.stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'look', agentName: 'look' }));
    activities = path.join(project.stateDir, 'episodes', 'activities');
    const writer = new EpisodicMemory({ stateDir: project.stateDir });
    const old = new Date(Date.now() - 10 * 24 * 3600_000);
    for (let i = 0; i < FOLDERS; i++) {
      writer.saveDigest(digest(`s-${i}`, i < RECENT ? i + 1 : 14_400));
      if (i >= RECENT) fs.utimesSync(path.join(activities, `s-${i}`), old, old);
    }
    memory = new EpisodicMemory({ stateDir: project.stateDir }); // as after a restart: nothing is indexed
  });

  afterEach(() => {
    vi.restoreAllMocks();
    project.cleanup();
  });

  it('every folder is looked at in the background before the main thread asks for it', async () => {
    const seen = new Set<string>();
    const early: string[] = [];
    const statAsync = fs.promises.stat.bind(fs.promises);
    const statSync = fs.statSync.bind(fs);
    vi.spyOn(fs.promises, 'stat').mockImplementation((async (p: fs.PathLike) => {
      const st = await statAsync(p);
      seen.add(String(p));
      return st;
    }) as never);
    vi.spyOn(fs, 'statSync').mockImplementation(((p: fs.PathLike, o?: never) => {
      if (inActivities(p) && !seen.has(String(p))) early.push(String(p));
      return statSync(p, o);
    }) as never);

    const res = await ask();
    expect(res.status).toBe(200);
    expect(res.body.sources.map((s: { name: string }) => s.name)).toContain('episodes');
    expect(early).toEqual([]);
    expect([...seen].filter(inActivities)).toHaveLength(FOLDERS);
  });

  it('the main thread reads only the ten digests it shows, not every new one', async () => {
    const reads = vi.spyOn(fs, 'readFileSync');
    const res = await ask();
    expect(res.status).toBe(200);
    expect(reads.mock.calls.filter(c => inActivities(c[0]))).toHaveLength(10);
  });

  it('the answer is the same as without the background look', async () => {
    const plain = new WorkingMemoryAssembler({ episodicMemory: new EpisodicMemory({ stateDir: project.stateDir }) }).assemble({});
    expect((await ask()).body.context).toBe(plain.context);
  });

  it('a digest saved while the folder is being looked at is in the next answer', async () => {
    const late = digest('s-0', 0);
    memory.getRecentActivity(24, 10);
    memory.saveDigest(digest('s-0', 2));
    const readdir = fs.promises.readdir.bind(fs.promises);
    let id = '';
    vi.spyOn(fs.promises, 'readdir').mockImplementation((async (p: fs.PathLike) => {
      const files = await readdir(p);
      if (!id && String(p) === path.join(activities, 's-0')) id = memory.saveDigest(late);
      return files;
    }) as never);
    await memory.lookAheadForRecent(24);
    expect(id).not.toBe('');
    expect(memory.getRecentActivity(24, 10)[0].id).toBe(id);
  });

  it('a damaged digest or a folder that disappears does not fail the background look', async () => {
    fs.writeFileSync(path.join(activities, 's-1', 'damaged.json'), '{');
    const statAsync = fs.promises.stat.bind(fs.promises);
    vi.spyOn(fs.promises, 'stat').mockImplementation((async (p: fs.PathLike) => {
      if (String(p).endsWith('s-2')) throw Object.assign(new Error('gone'), { code: 'ENOENT' });
      return statAsync(p);
    }) as never);
    await expect(memory.lookAheadForRecent(24)).resolves.toBeUndefined();
  });

  it('requests that arrive together share one look', async () => {
    const stats = vi.spyOn(fs.promises, 'stat');
    await Promise.all([memory.lookAheadForRecent(24), memory.lookAheadForRecent(24), memory.lookAheadForRecent(24)]);
    // One per folder, and one more for each folder whose new digests were read.
    expect(stats.mock.calls.filter(c => inActivities(c[0]))).toHaveLength(FOLDERS + RECENT);
  });
});
