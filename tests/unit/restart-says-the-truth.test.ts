// safe-fs-allow: test file — tmpdir only.
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SHARED_INFRA_FLAGS } from '../../src/messaging/shared/FeatureFlags.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
const routerBefore = SHARED_INFRA_FLAGS.useSharedCommandRouter;
afterEach(() => {
  SHARED_INFRA_FLAGS.useSharedCommandRouter = routerBefore;
  while (dirs.length) SafeFsExecutor.safeRmSync(dirs.pop()!, { recursive: true, force: true, operation: 'tests/unit/restart-says-the-truth.test.ts' });
});

async function restart(answer: unknown): Promise<string[]> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'restart-truth-'));
  dirs.push(dir);
  const telegram = new TelegramAdapter({ token: 'test', chatId: '-1001', authorizedUserIds: [1] } as never, dir);
  const sent: string[] = [];
  vi.spyOn(telegram, 'sendToTopic').mockImplementation((async (_topic: number, text: string) => { sent.push(text); return 1; }) as never);
  vi.spyOn(telegram, 'getSessionForTopic').mockReturnValue('demo-session');
  telegram.onRestartSession = (async () => answer) as never;
  expect(await telegram.handleCommand('/restart', 42, 1)).toBe(true);
  return sent;
}

describe.each([['the shared command table', true], ['the older command list', false]])('/restart in Telegram, %s', (_name, shared) => {
  it('gives the reason and does not say "restarted" when nothing was restarted', async () => {
    SHARED_INFRA_FLAGS.useSharedCommandRouter = shared;
    const sent = await restart('Not restarted: please wait.');
    expect(sent.at(-1)).toBe('Not restarted: please wait.');
    expect(sent).not.toContain('Session restarted.');
  });

  it('still says "Session restarted." when it was', async () => {
    SHARED_INFRA_FLAGS.useSharedCommandRouter = shared;
    expect((await restart(null)).at(-1)).toBe('Session restarted.');
  });
});

it('the server hands the outcome back, also while restarts are not ready yet', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf-8');
  const start = src.indexOf('telegram.onRestartSession = async');
  const body = src.slice(start, src.indexOf('telegram.onListSessions', start));
  expect(body).toContain('return restartRefusalText(undefined);');
  expect(body).toContain('return restartRefusalText(result);');
});
