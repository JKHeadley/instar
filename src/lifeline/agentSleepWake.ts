/**
 * An admitted Telegram update cancels a pending stop or wakes a slept server.
 * The existing forward and retry queue owns delivery in either case.
 */
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import fs from 'node:fs';
import path from 'node:path';

/**
 * If a slept-marker is present, write a wake-request and return true.
 * Returns false when no wake is needed, including a cancelled stop.
 */
export function writeWakeRequestIfSlept(stateDir: string, nowIso: string): boolean {
  // TelegramLifeline and its supervisor share an event loop. Neither this
  // cancellation nor checkSleepRequest yields between checking and acting.
  // Before the marker, withdraw the stale request before forwarding. After
  // the marker, use the normal wake and queued replay below.
  const pending = path.join(stateDir, 'state', 'sleep-requested.json');
  if (fs.existsSync(pending)) {
    try {
      SafeFsExecutor.safeUnlinkSync(pending, { operation: 'agentSleepWake:cancelPendingSleep' });
    } catch (error) {
      // If the request still exists, let poll retry before it advances the
      // offset. Never acknowledge a handoff while a stale stop is armed.
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  try {
    const stateSub = path.join(stateDir, 'state');
    if (!fs.existsSync(path.join(stateSub, 'slept-marker.json'))) return false;
    fs.mkdirSync(stateSub, { recursive: true });
    fs.writeFileSync(
      path.join(stateSub, 'wake-requested.json'),
      JSON.stringify({ requestedBy: 'TelegramLifeline', requestedAt: nowIso }),
    );
    return true;
  } catch {
    return false; // @silent-fallback-ok — forward retry/queue still delivers the message
  }
}
