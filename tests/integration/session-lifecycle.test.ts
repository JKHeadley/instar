/**
 * Integration test — the monitor's sessionComplete event, with a real tmux session and a mock claude
 * script. Spawning, output, reaping, killing and the session limit are in tests/e2e/session-management-e2e.test.ts.
 *
 * Requires tmux to be installed. Skips if not available.
 */

import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { SessionManager } from '../../src/core/SessionManager.js';
import { detectTmuxPath } from '../../src/core/Config.js';
import {
  createTempProject,
  createMockClaude,
  waitFor,
} from '../helpers/setup.js';
import type { TempProject } from '../helpers/setup.js';
import { startPrivateTmuxServer, type PrivateTmuxServer } from '../helpers/privateTmuxServer.js';

const TMUX_PREFIX = 'akit-integ-';

// Skip entire suite if tmux is not available
const tmuxPath = detectTmuxPath();
const describeMaybe = tmuxPath ? describe : describe.skip;

describeMaybe('Session Lifecycle (integration)', () => {
  let project: TempProject;
  let mockClaudePath: string;
  let sm: SessionManager;
  let tmuxServer: PrivateTmuxServer | undefined;

  beforeAll(() => {
    // Its own persistent (exit-empty off) tmux server, as production keeps: see privateTmuxServer.ts.
    tmuxServer = startPrivateTmuxServer(tmuxPath!, 'tests/integration/session-lifecycle.test.ts');
    project = createTempProject();
    mockClaudePath = createMockClaude(project.dir);

    sm = new SessionManager(
      {
        tmuxPath: tmuxPath!,
        claudePath: mockClaudePath,
        projectDir: project.dir,
        maxSessions: 3,
        protectedSessions: [],
        completionPatterns: ['Session ended'],
      },
      project.state,
    );
  });

  // A failed completion check must not leave its session behind.
  afterEach(() => {
    for (const session of project.state.listSessions({ status: 'running' })) {
      sm.killSession(session.id);
    }
  });

  afterAll(() => {
    // A failed beforeAll can leave sm or project unset; the private server is stopped whatever happens.
    try {
      sm?.stopMonitoring();
      project?.cleanup();
    } finally {
      tmuxServer?.stop();
    }
  });

  it('emits sessionComplete via monitoring', { timeout: 30000 }, async () => {
    const completedSessions: string[] = [];
    sm.on('sessionComplete', (session) => {
      completedSessions.push(session.id);
    });

    const session = await sm.spawnSession({
      name: `${TMUX_PREFIX}monitor`,
      prompt: 'echo test',
    });

    // SessionManager leaves a session alone for its first 15 s. Once the program is really gone, move
    // the recorded start back instead of waiting that out.
    await waitFor(() => !sm.isSessionAlive(session.tmuxSession), 10_000);
    project.state.saveSession({ ...project.state.getSession(session.id)!, startedAt: new Date(Date.now() - 16_000).toISOString() });

    // Start monitoring with fast interval
    sm.startMonitoring(500);

    await waitFor(
      () => completedSessions.includes(session.id),
      25000,
    );

    expect(completedSessions).toContain(session.id);
    sm.stopMonitoring();
  });
});
