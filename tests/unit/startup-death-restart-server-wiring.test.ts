/**
 * Wiring integrity for startup-death-restart: the composition root must hand
 * wireStartupDeathRestart the REAL topic respawn, the shared operator-stop
 * check, the stand-down registry, and dispose it at shutdown. Source-parse is
 * the established convention for server.ts wiring (see
 * topic-profile-server-wiring.test.ts).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('server wiring: startup-death restart', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf-8');
  const start = src.indexOf('_startupDeathRestart = wireStartupDeathRestart(sessionManager, {');
  const block = src.slice(start, start + 3500);

  it('is wired once, after the sessionExited reap-log listener', () => {
    expect(start).toBeGreaterThan(0);
    expect(src.indexOf('_startupDeathRestart = wireStartupDeathRestart(')).toBe(src.lastIndexOf('_startupDeathRestart = wireStartupDeathRestart('));
    expect(start).toBeGreaterThan(src.indexOf("sessionManager.on('sessionExited'"));
    expect(src).toContain("import { wireStartupDeathRestart } from '../core/startupDeathRestart.js';");
  });

  it('restarts through respawnSessionForTopic, not a new spawn path or the dropped-message route', () => {
    expect(block).toContain('await respawnSessionForTopic(sessionManager, telegram, tmuxSession, topicId,');
    expect(block).not.toContain('/internal/telegram-forward');
    expect(block).not.toContain('pendingInjections');
  });

  it('reuses the shared operator-stop check (unknown reads as stopped) and the stand-down registry', () => {
    expect(block).toContain('_sharedOperatorStopSince ? _sharedOperatorStopSince(topicId, sinceIso) : true');
    expect(block).toContain('reg.isEnforcing(reg.getByTopic(topicId))');
  });

  it('raises one HIGH attention item per topic with a stable id', () => {
    expect(block).toContain('id: `startup-death-restart-${topicId}`');
    expect(block).toContain("priority: 'HIGH'");
    expect(block).toContain('keeps stopping while it starts; I tried twice');
  });

  it('is disposed at shutdown', () => {
    const shutdownAt = src.indexOf('_shuttingDown = true;');
    expect(src.indexOf('_startupDeathRestart?.dispose()', shutdownAt)).toBeGreaterThan(shutdownAt);
    expect(src.indexOf('_startupDeathRestart?.dispose()', shutdownAt) - shutdownAt).toBeLessThan(400);
  });
});
