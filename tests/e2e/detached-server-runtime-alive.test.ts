import { expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../../src/commands/server.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const tmux = vi.hoisted(() => vi.fn());
vi.mock('../../src/core/Config.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/core/Config.js')>(),
  detectTmuxPath: tmux,
}));

it('the detached start uses the agent runtime and passes the chosen directory to tmux', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'server start-'));
  const stateDir = path.join(dir, '.instar');
  const node = path.join(stateDir, 'bin', 'node');
  const recorder = path.join(dir, 'tmux');
  try {
    fs.mkdirSync(path.dirname(node), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({
      projectName: 'harbour', port: 4040,
      sessions: { framework: 'claude-code', claudePath: process.execPath, tmuxPath: recorder },
    }));
    fs.writeFileSync(node, '#!/bin/sh\nexec "' + process.execPath + '" "$@"\n', { mode: 0o755 });
    // Capture the real start command. Never launch a second server.
    fs.writeFileSync(recorder, '#!/bin/sh\n[ "$1" = new-session ] || exit 1\nfor last do :; done\nprintf "%s" "$last" > "$0.command"\n', { mode: 0o755 });
    tmux.mockReturnValue(recorder);
    vi.spyOn(LiveConfig.prototype, 'start').mockImplementation(() => {});
    await startServer({ dir });
    const command = fs.readFileSync(recorder + '.command', 'utf8');
    expect(command).toContain("'--foreground' '--dir' '" + dir + "'");
    expect(command.startsWith("'" + node + "' ")).toBe(true);
  } finally {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/detached-server-runtime-alive.test.ts' });
  }
});
