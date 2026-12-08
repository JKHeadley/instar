/**
 * The group's single Dashboard topic belongs to the lead machine
 * (docs/specs/standby-dashboard-topic.md). A standby never creates, verifies or renames
 * it, even with a real bot token, and no machine calls Telegram without a token
 * (M5, 2026-12-08: a standby with an empty token sent a tokenless createForumTopic, 404).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';

const okFetch = () =>
  vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ ok: true, result: { message_id: 1, message_thread_id: 77, name: 'Dashboard' } }),
    text: async () => JSON.stringify({ ok: true, result: { message_id: 1, message_thread_id: 77, name: 'Dashboard' } }),
  });

describe('ensureDashboardTopic: only the lead machine touches the Dashboard topic', () => {
  let tmpDir: string;
  const adapters: TelegramAdapter[] = [];
  const make = (config: Record<string, unknown>) => {
    const a = new TelegramAdapter({ chatId: '-100123456', pollIntervalMs: 100, ...config } as never, path.join(tmpDir, '.instar'));
    adapters.push(a);
    return a;
  };

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-dash-lead-'));
    // The adapter persists a new topic id to <stateDir>/../config.json, so keep stateDir one
    // level inside the private folder.
    fs.mkdirSync(path.join(tmpDir, '.instar'));
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    for (const a of adapters.splice(0)) await a.stop();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/telegram-dashboard-topic-lead.test.ts' });
  });

  it('a standby with a real token and no topic id creates nothing and calls Telegram not at all', async () => {
    const fetchMock = okFetch();
    vi.stubGlobal('fetch', fetchMock);
    const adapter = make({ token: '123456789:AAEreal-looking-token-value-0123456789' });
    const create = vi.spyOn(adapter, 'createForumTopic');
    expect(await adapter.ensureDashboardTopic({ leadMachine: false })).toBeNull();
    expect(create).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a standby with a real token and the shared topic id does not verify, rename or recreate it', async () => {
    const fetchMock = okFetch();
    vi.stubGlobal('fetch', fetchMock);
    const adapter = make({ token: '123456789:AAEreal-looking-token-value-0123456789', dashboardTopicId: 5 });
    const create = vi.spyOn(adapter, 'createForumTopic');
    expect(await adapter.ensureDashboardTopic({ leadMachine: false })).toBeNull();
    expect(create).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('the lead with an empty token makes no Telegram call and names the reason', async () => {
    const fetchMock = okFetch();
    vi.stubGlobal('fetch', fetchMock);
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    const adapter = make({ token: '' });
    const create = vi.spyOn(adapter, 'createForumTopic');
    expect(await adapter.ensureDashboardTopic({ leadMachine: true })).toBeNull();
    expect(create).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledWith(expect.objectContaining({
      feature: 'TelegramAdapter.ensureDashboardTopic',
      reason: 'no-usable-bot-token',
    }));
  });

  it('the lead with a real token and no topic id still creates the topic (the other side of the boundary)', async () => {
    vi.stubGlobal('fetch', okFetch());
    const adapter = make({ token: '123456789:AAEreal-looking-token-value-0123456789' });
    const create = vi.spyOn(adapter, 'createForumTopic').mockResolvedValue({ topicId: 77, name: 'Dashboard' });
    expect(await adapter.ensureDashboardTopic({ leadMachine: true })).toBe(77);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('server.ts passes the live lead state, and no caller omits it', () => {
    const root = path.resolve(__dirname, '../..');
    const server = fs.readFileSync(path.join(root, 'src/commands/server.ts'), 'utf8');
    expect(server).toContain('const dashboardLead = coordinator.isAwake; // awake-boot-ingress: dashboard-topic');
    const calls = [...server.matchAll(/ensureDashboardTopic\(([^)]*)\)/g)].map(m => m[1]);
    expect(calls).toEqual(['{ leadMachine: dashboardLead }']);
  });

  it('every other Dashboard pin is gated on the live lead role', () => {
    const root = path.resolve(__dirname, '../..');
    const server = fs.readFileSync(path.join(root, 'src/commands/server.ts'), 'utf8');
    const routes = fs.readFileSync(path.join(root, 'src/server/routes.ts'), 'utf8');
    // The wake path re-pins only on the lead, reading the role when it runs.
    expect(server).toMatch(/if \(telegram && coordinator\.isAwake\) \{ \/\/ awake-boot-ingress: live-role-check\s*\n\s*await telegram\.broadcastDashboardUrl\(tunnelUrl/);
    // The refresh route answers 'skipped' on a standby before it can pin.
    const at = routes.indexOf('await ctx.telegram.broadcastDashboardUrl(tunnelUrl, tunnelType)');
    expect(at).toBeGreaterThan(0);
    expect(routes.slice(Math.max(0, at - 600), at)).toContain("if (ctx.coordinator?.enabled && !ctx.coordinator.isAwake) {");
    // Exactly three telegram broadcast call sites: boot (inside the lead-only branch), wake, route.
    expect([...server.matchAll(/telegram\.broadcastDashboardUrl\(/g)].length).toBe(2);
    expect([...routes.matchAll(/telegram\.broadcastDashboardUrl\(/g)].length).toBe(1);
  });

  it('server.ts names a missing bot token at boot instead of at takeover', () => {
    const root = path.resolve(__dirname, '../..');
    const server = fs.readFileSync(path.join(root, 'src/commands/server.ts'), 'utf8');
    expect(server).toMatch(/feature: 'TelegramAdapter\.token',[\s\S]{0,200}reason: 'no-usable-bot-token'/);
  });
});
