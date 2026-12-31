/** Real runtime-generated configuration disclosure survives the shipped app's summary decoder. */
import { afterAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { createServer, type Server } from 'node:http';
import { LocalAttentionItems } from '../../src/core/LocalAttentionItems.js';
import { ownerNeedsTrustApprovalCandidate } from '../../src/server/ownerNeedsTrustApproval.js';
import { NEEDS_CANARY_FIRST_DELAY_MS } from '../../src/server/needsRoutes.js';
import { bootTrustAppServer, cleanupTrustAppServers, DISCLOSURE, DHASH } from '../helpers/trustAppServer.js';

const listeners: Server[] = [];
afterAll(async () => {
  await Promise.all(listeners.map(server => new Promise<void>(resolve => server.close(() => resolve()))));
  await cleanupTrustAppServers('tests/e2e/app-approval-disclosure-alive.test.ts');
});

describe('App approval disclosure E2E', () => {
  it('renders a long real configuration proposal whole before its exact device approval applies it', async () => {
    let source: { requestId: string; proposalHash: string } | null = null;
    const s = await bootTrustAppServer('approval-disclosure-e2e-', undefined, null, runtime => (item, req) =>
      (item.title === 'Trust approval fixture' && source ? ownerNeedsTrustApprovalCandidate(runtime.service, req, source) : null) ?? undefined,
    );
    const listener = s.app.listen(0, '127.0.0.1');
    listeners.push(listener);
    if (!listener.listening) await new Promise<void>(resolve => listener.once('listening', resolve));
    s.config.port = (listener.address() as { port: number }).port;
    const attention = new LocalAttentionItems(s.stateDir);
    expect(attention.raise({ id: 'trust-approval-fixture', title: 'Trust approval fixture', category: 'desktop', priority: 'HIGH', source: 'agent', summary: 'A disposable request.' })).toBe(true);
    const mac = await s.pair({ local: true, name: 'Disclosure test Mac' });
    const accepted = await mac.act({ action: 'accept-device', target: mac.id, keyFingerprint: mac.fp, disclosureHash: DHASH }, '/mobile/trust/device-acceptance',
      { keyFingerprint: mac.fp, disclosureHash: DHASH, disclosure: DISCLOSURE, keyPolicy: 'biometryCurrentSet' }, `accept-device ${mac.id} ${mac.fp} ${DHASH}`);
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
    const services = Object.fromEntries(['calendar', 'email', 'documents', 'tasks', 'contacts', 'messages', 'notes', 'files'].map(name => [name, { permissions: ['read', 'write', 'modify', 'delete'], requireApproval: ['delete'] }]));
    const patch = { externalOperations: { enabled: false, services } };
    const opened = await s.bearer(request(s.app).post('/trust/requests')).send({ change: { kind: 'config-patch', patch }, reason: 'The invented test needs it today.' });
    expect(opened.status, JSON.stringify(opened.body)).toBe(202);
    expect(opened.body.via).toBe('device');
    const original = s.runtime.store.request(opened.body.requestId)!;
    expect(original.summary.some(line => Array.from(line).length > 400)).toBe(true);
    const listed = await mac.signed('GET', '/mobile/trust/requests');
    expect(listed.status, JSON.stringify(listed.body)).toBe(200);
    const row = listed.body.requests.find((r: { requestId: string }) => r.requestId === opened.body.requestId);
    const approval = s.runtime.service.openDeviceApprovalDisclosure(mac.id, row.requestId);
    expect(approval).toEqual({ requestId: row.requestId, proposalHash: row.proposalHash, summary: row.summary });
    expect(s.runtime.service.openDeviceApprovalDisclosure('different-device', row.requestId)).toBeNull();
    source = { requestId: row.requestId, proposalHash: 'wrong' };
    const needs = () => mac.signed('GET', '/mobile/needs').set('X-Instar-Needs-Contract', 'in-place-v2');
    expect((await needs().expect(200)).body.items).toEqual([]);
    source = { requestId: row.requestId, proposalHash: row.proposalHash };
    expect((await needs().expect(200)).body.items).toEqual([expect.objectContaining({
      title: 'Review a trust change', action: { kind: 'approval', requestId: row.requestId },
    })]);
    const decoded = (row.summary as string[]).slice(0, 40).map(line => [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(line)].slice(0, 400).map(part => part.segment).join(''));
    expect(decoded).toEqual(row.summary);
    expect(decoded[0]).toMatch(/^Trust-app would like to switch off the check before it uses outside services\.$/); // the app shows no title: the request itself comes first
    expect(decoded.join('')).toContain('The exact request:');
    expect(decoded.join('').endsWith(original.summary.join('\n'))).toBe(true);
    expect(decoded.join('')).toContain('"notes"');
    expect(decoded.join('')).toContain('"files"');
    const outcome = await mac.act({ action: 'approve-widening', target: row.requestId, proposalHash: row.proposalHash }, `/mobile/trust/requests/${row.requestId}/approve`,
      { proposalHash: row.proposalHash }, `approve-widening ${row.requestId} ${row.proposalHash}`);
    expect(outcome.status, JSON.stringify(outcome.body)).toBe(200);
    expect(outcome.body.status).toBe('applied');
    expect((await needs().expect(200)).body.items).toEqual([]);
    expect(s.runtime.service.openDeviceApprovalDisclosure(mac.id, row.requestId)).toBeNull();
    const actual = JSON.parse(fs.readFileSync(path.join(s.stateDir, 'config.json'), 'utf8'));
    expect(actual.externalOperations).toEqual(patch.externalOperations);
  });
  it('uses the configured server provider for a signed board-policy request across device approval enrollment', async () => {
    const timers = vi.spyOn(globalThis, 'setTimeout');
    const s = await bootTrustAppServer('needs-production-provider-e2e-', undefined, null, undefined, true);
    const canaryStarts = timers.mock.calls.filter(([fn, ms]) => ms === NEEDS_CANARY_FIRST_DELAY_MS && String(fn).includes('needsCanary')).map(([fn]) => fn as () => void);
    timers.mockRestore();
    const accountIds = ['sagemind-dawn', 'sagemind-adriana'];
    const accountReads = new Map<string, object>([
      ['/subscription-pool?scope=pool', {
        enabled: true,
        accounts: accountIds.map((id, index) => ({
          id, nickname: ['Dawn test account', 'Adriana test account'][index], framework: 'claude-code',
          status: 'needs-reauth', loginCheck: 'ok', machineId: 'm_mini', machineNickname: 'Mac Mini',
        })),
      }],
      ['/subscription-relogin?scope=pool', {
        episodes: accountIds.map(accountId => ({
          id: `repair-${accountId}`, accountId, state: 'suggested', mode: 'approval', machineId: 'm_mini',
        })),
        // The Mini repairs sign-ins by itself, so its two rows are agent work.
        pool: { failed: [], configs: [{ machineId: 'm_mini', mode: 'unattended' }] },
      }],
    ]);
    const listener = createServer((req, res) => {
      const fixture = accountReads.get(req.url ?? '');
      if (!fixture) { s.app(req, res); return; }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(fixture));
    }).listen(0, '127.0.0.1');
    listeners.push(listener);
    if (!listener.listening) await new Promise<void>(resolve => listener.once('listening', resolve));
    s.config.port = (listener.address() as { port: number }).port;
    // The canary runs with the gate on too: the server scheduled it, and its real loopback trip comes back in both formats.
    const canary = async () => (await s.bearer(request(s.app).get('/needs/canary')).expect(200)).body;
    expect(await canary()).toMatchObject({ lastRunAt: null, consecutiveMisses: 0 });
    expect(canaryStarts).toHaveLength(1);
    canaryStarts[0]();
    await vi.waitFor(async () => { const c = await canary(); expect(c.lastOkAt ?? c.lastMiss).not.toBeNull(); }, { timeout: 60_000, interval: 100 });
    expect(await canary()).toMatchObject({ lastMiss: null, consecutiveMisses: 0, noticeRaised: false });
    const mac = await s.pair({ local: true, name: 'Board policy test Mac' });
    // Rows the production provider keeps exactly as today (legacy) are not what this test is about.
    const full = () => mac.signed('GET', '/mobile/needs').set('X-Instar-Needs-Contract', 'in-place-v2').expect(200);
    const needs = async () => {
      const r = await full();
      r.body.items = (r.body.items ?? []).filter((i: { legacy?: boolean }) => i.legacy !== true);
      return r;
    };
    // An ask whose in-place approval cannot be confirmed keeps today's row and link (needs-you-owner-source-adapters §1).
    const keptAsToday = async (requestId: string) => expect((await full()).body.items).toEqual(expect.arrayContaining([expect.objectContaining({
      id: `need:trust:${requestId}`, source: 'trust-requests', legacy: true, parser: 'legacy-v1', action: { kind: 'href', href: `#/settings/allowed?s=approvals&request=${requestId}` },
    })]));
    expect((await needs()).body).toMatchObject({ schemaVersion: 2, items: [] });
    // Main #3887: the two Mini sign-in repairs are agent work, kept out of the owner's list entirely (not even as
    // legacy rows) and counted as diverted, on both client contracts.
    const first = (await full()).body;
    expect(first.items.filter((i: { source?: string }) => i.source === 'accounts')).toEqual([]);
    expect(first.divertedCount).toBeGreaterThanOrEqual(2);
    const v1 = (await mac.signed('GET', '/mobile/needs').set('X-Instar-Needs-Contract', 'in-place-v1').expect(200)).body;
    expect((v1.items ?? []).filter((i: { source?: string }) => i.source === 'accounts')).toEqual([]);

    const proposed = await s.bearer(request(s.app).post('/trust/requests'))
      .send({ change: { kind: 'slack-role', slackUserId: 'U000SAMPLE', displayName: 'Maya', role: 'admin', mode: 'register' }, reason: 'The invented test needs it today.' }).expect(202);
    expect(proposed.body.status).toBe('awaiting-acceptance');
    expect((await needs()).body).toMatchObject({ items: [], couldNotCheckApprovalCount: 1 });
    await keptAsToday(proposed.body.requestId);

    const accepted = await mac.act({ action: 'accept-device', target: mac.id, keyFingerprint: mac.fp, disclosureHash: DHASH }, '/mobile/trust/device-acceptance',
      { keyFingerprint: mac.fp, disclosureHash: DHASH, disclosure: DISCLOSURE, keyPolicy: 'biometryCurrentSet' }, `accept-device ${mac.id} ${mac.fp} ${DHASH}`);
    expect(accepted.status).toBe(200);
    const result = await needs();
    expect(result.body.items).toEqual([expect.objectContaining({
      source: 'trust-requests', ownerAction: 'approve', action: { kind: 'approval', requestId: proposed.body.requestId },
    })]);
    const settings = await s.bearer(request(s.app).post('/trust/requests'))
      .send({ change: { kind: 'config-patch', patch: { externalOperations: { enabled: false } } }, reason: 'The invented test needs it today.' }).expect(202);
    expect((await needs()).body.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: { kind: 'approval', requestId: proposed.body.requestId } }),
      expect.objectContaining({ action: { kind: 'approval', requestId: settings.body.requestId } }),
    ]));

    s.config.mobilePairing!.trustApproval = { enabled: false };
    expect((await needs()).body).toMatchObject({ items: [], couldNotCheckApprovalCount: 2 });
    await keptAsToday(proposed.body.requestId);
    await keptAsToday(settings.body.requestId);
  });

});
