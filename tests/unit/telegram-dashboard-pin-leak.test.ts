/**
 * The pinned Dashboard message is read by every member of the Telegram group, so it
 * never carries the dashboard PIN: not a real one, and not the internal placeholder
 * "(check your config)" that once reached a user as their PIN (2026-06-06, topic 5).
 * It says how the owner gets the PIN in their private chat instead.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SecretStore } from '../../src/core/SecretStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DASHBOARD_PIN_PLACEHOLDER, DASHBOARD_PIN_VAULT_KEY } from '../../src/core/dashboardPin.js';

const URL = 'https://echo.example.dev';
const PIN = '481516';
const dirs: string[] = [];

/** The adapter of an agent whose PIN is in the vault, with the config value an older version passed in. */
function makeAdapter(dashboardPin: unknown, messageId?: number) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-tg-dashpin-'));
  dirs.push(dir);
  new SecretStore({ stateDir: dir, forceFileKey: true }).set(DASHBOARD_PIN_VAULT_KEY, PIN);
  if (messageId !== undefined) {
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'state', 'dashboard-message.json'), JSON.stringify({ messageId }));
  }
  const config = { token: '', chatId: '-100123456', dashboardTopicId: 5, dashboardPin };
  const adapter = new TelegramAdapter(config, dir);
  const texts: string[] = [];
  vi.spyOn(adapter as unknown as { apiCall: (m: string, p: { text?: string }) => Promise<unknown> }, 'apiCall')
    .mockImplementation(async (_method, params) => { if (params.text) texts.push(params.text); return { message_id: 77 }; });
  vi.spyOn(adapter, 'sendToTopic').mockImplementation(async (_topic, text) => { texts.push(text); return { messageId: 77 } as never; });
  return { adapter, texts };
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const d of dirs.splice(0)) {
    SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/telegram-dashboard-pin-leak.test.ts' });
  }
});

describe('the pinned Dashboard message never carries the PIN', () => {
  for (const tunnel of ['named', 'quick'] as const) {
    for (const [shape, value] of [['a real PIN', PIN], ['an unresolved vault reference', { secret: true }], ['the placeholder', DASHBOARD_PIN_PLACEHOLDER]] as const) {
      it(`${tunnel} link, config holds ${shape}: a new message has the link and no PIN`, async () => {
        const { adapter, texts } = makeAdapter(value);
        await adapter.broadcastDashboardUrl(URL, tunnel);
        expect(texts).toHaveLength(1);
        expect(texts[0]).toContain(`${URL}/dashboard`);
        expect(texts[0]).not.toMatch(/\d{6}/);
        expect(texts[0]).not.toContain(DASHBOARD_PIN_PLACEHOLDER);
        expect(texts[0]).not.toContain('[object Object]');
        expect(texts[0]).toContain('Write "fix dashboard" in the Attention topic');
      });
    }
  }

  it('the edit of an already pinned message takes the PIN off it', async () => {
    const { adapter, texts } = makeAdapter(PIN, 88);
    expect(await adapter.broadcastDashboardUrl(URL, 'named')).toMatchObject({ edited: true, messageId: 88 });
    expect(texts).toHaveLength(1);
    expect(texts[0]).not.toContain(PIN);
  });
});
