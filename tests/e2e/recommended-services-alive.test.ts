/**
 * Production-path proof (docs/specs/recommended-services.md, Testing): AgentServer serves the
 * ledger it is given, the route answers 200 not 503, a no reaches the ledger through the real PIN
 * check, and it survives a restart. With no ledger the route answers 503.
 */
import { describe, it, expect, afterAll, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { GitStateManager } from '../../src/core/GitStateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { createMockSessionManager, waitFor } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { markNewAgent } from '../../src/recommended/offerPrerequisites.js';
import { RecommendedServicesLedger } from '../../src/recommended/RecommendedServicesLedger.js';
import { reportVoiceUnreadable } from '../../src/core/VoiceTranscription.js';
import { readRestoreMarker, writeRestoreMarker } from '../../src/core/restoreMarker.js';
import { EventEmitter } from 'node:events';
import type { InstarConfig } from '../../src/core/types.js';
import type { MachineKeyLookup, MachineSigner } from '../../src/core/AppRecordSignatures.js';

const servers: AgentServer[] = [];
const dirs: string[] = [];
const { privateKey } = crypto.generateKeyPairSync('ed25519');
const signer: MachineSigner = {
  machineId: () => 'm_e2e', signerKeyHash: () => 'h',
  sign: (p: string) => ({ machineId: 'm_e2e', signerKeyHash: 'h', sig: crypto.sign(null, Buffer.from(p), privateKey).toString('base64') }) as ReturnType<MachineSigner['sign']>,
};
const AUTH = 'e2e-token';
const PIN = '123456';

function boot(withLedger: boolean, extra: Record<string, unknown> = {}, prep?: (stateDir: string) => void, tunnel?: unknown, more: Record<string, unknown> = {}) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'rec-e2e-'));
  dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  prep?.(stateDir);
  const config = {
    projectName: 'rec-e2e', projectDir: dir, stateDir, port: 0, host: '127.0.0.1', version: '0.0.0', authToken: AUTH, dashboardPin: PIN,
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {}, ...extra,
  } as unknown as InstarConfig;
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  const makeLedger = (now?: () => Date) => new RecommendedServicesLedger({ stateDir, signer, now, keyLookup: (() => ({ status: 'unknown' })) as unknown as MachineKeyLookup });
  const server = new AgentServer({
    config, sessionManager, state: new StateManager(stateDir), initiativeTracker: new InitiativeTracker(stateDir),
    ...(withLedger ? { recommendedServicesLedger: makeLedger() } : {}),
    ...(tunnel ? { tunnel } : {}),
    ...more,
  } as any);
  servers.push(server);
  return { server, makeLedger };
}

afterAll(async () => {
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/recommended-services-alive.test.ts' });
});

describe('recommended services: production wiring', () => {
  it('is alive: 200, a no through the real PIN check, and it survives a restart', async () => {
    const { server, makeLedger } = boot(true);
    const app = server.getApp();
    const list = await request(app).get('/recommended-services').set('Authorization', `Bearer ${AUTH}`);
    expect(list.status).toBe(200);
    expect(list.body.offersLive).toBe(false);
    expect(list.body).toMatchObject({ migrationComplete: false, firstResult: null });
    const jev = list.body.services.find((row: { service: string }) => row.service === 'jev');
    // All nine recipes are live-proven, so every service is available on every agent, with no proving list.
    expect(jev).toMatchObject({ name: 'Jev (TypeSafe)', backupStatus: 'specified', choice: 'unset', available: true });
    expect(list.body.services.filter((row: { available: boolean }) => row.available).map((row: { service: string }) => row.service)).toEqual(['tailscale', 'cloudflare-domain', 'telegram', 'jev', 'bitwarden', 'github-state-backup', 'second-ai-door', 'voice-transcription', 'email']);

    const noPin = await request(app).post('/recommended-services/jev/no').set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').send({});
    expect(noPin.status).toBe(403);

    const no = await request(app).post('/recommended-services/jev/no').set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').send({ pin: PIN, reason: 'cost' });
    expect(no.status).toBe(200);
    expect(no.body).toMatchObject({ choice: 'no', reason: 'cost' });
    expect(makeLedger().effective('jev').choice).toBe('no');

    // No token is needed to reach the confirm route. Cloudflare, the last recipe proven (2026-11-16), is reachable too:
    // on this bare server it stops at the missing owner, never at "not available". (An unproven row's refusal is covered
    // in tests/integration/recommended-services-confirm.test.ts.)
    const cloudflare = await request(app).get('/recommended-services/cloudflare-domain/confirm');
    expect([200, 409]).toContain(cloudflare.status);
    if (cloudflare.status === 409) expect(cloudflare.body.error).toBe('no-owner');
    // Jev's page is reachable through the real wiring; with no verified owner on this bare server it stops at that, never at "not available".
    const page = await request(app).get('/recommended-services/jev/confirm');
    expect([200, 409]).toContain(page.status);
    if (page.status === 409) expect(page.body.error).toBe('no-owner');
    const yes = await request(app).post('/recommended-services/jev/confirm').set('X-Instar-Request', '1').send({ token: 'forged', pin: PIN, answer: 'yes' });
    expect(yes.status).toBe(409);
    expect(makeLedger().effective('jev').choice).toBe('no');
    // Verifying Jev gets past "no recipe" and stops at the missing yes; so does Cloudflare now that its recipe is proven.
    const verify = await request(app).post('/recommended-services/jev/verify').set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').send({});
    expect(verify.status).toBe(409);
    expect(verify.body.error).toBe('not-granted-here');
    const cfVerify = await request(app).post('/recommended-services/cloudflare-domain/verify').set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').send({});
    expect(cfVerify.body.error).toBe('not-granted-here');
    const pageFile = await request(app).get('/dashboard/service-yes');
    expect(pageFile.status).toBe(200);
    expect(pageFile.headers['content-security-policy']).toContain("default-src 'none'");
  });

  it('captures the starting facts at a confirmed decline without recording the submitted words', async () => {
    let dir = '';
    const { server } = boot(true, { recommendedServices: { reoffers: { enabled: true } } }, d => { dir = d; });
    const no = await request(server.getApp()).post('/recommended-services/jev/no')
      .set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1')
      .send({ pin: PIN, reason: 'cost', comment: 'fictional private note' });
    expect(no.status).toBe(200);
    const raw = fs.readFileSync(path.join(dir, 'state', 'recommended-service-setup', 'offer-watch.json'), 'utf8');
    expect(JSON.parse(raw)).toMatchObject({ baseline: { jev: { available: true } }, reviews: [] });
    expect(raw).not.toContain('fictional private note');
  });

  it('answers 503 rather than pretending when this machine has no ledger', async () => {
    const { server } = boot(false);
    const res = await request(server.getApp()).get('/recommended-services').set('Authorization', `Bearer ${AUTH}`);
    expect(res.status).toBe(503);
  });

  it('the key route stores nothing on a fleet agent without a yes', async () => {
    const { server } = boot(true);
    const res = await request(server.getApp()).post('/recommended-services/jev/key')
      .set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').type('text/plain').send('a-key');
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('not-granted-here');
    // Every catalog row has a proven recipe now; the unproven refusal is covered in
    // tests/integration/recommended-services-confirm.test.ts with an injected recipe-less row.
  });

  it('the hold route works for proven services, Cloudflare included', async () => {
    const { server } = boot(true);
    const held = await request(server.getApp()).post('/recommended-services/jev/hold')
      .set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').send({});
    expect(held.status).toBe(200);
    expect(held.body.held).toBe(true);
    const cf = await request(server.getApp()).post('/recommended-services/cloudflare-domain/hold')
      .set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').send({});
    expect(cf.status).toBe(200);
    expect(cf.body.held).toBe(true);
  });

  it('the Bitwarden recipe is live on every agent: the copy route stops at the missing yes, a service without a copy has no such route', async () => {
    const { server } = boot(true);
    const app = server.getApp();
    const list = await request(app).get('/recommended-services').set('Authorization', `Bearer ${AUTH}`);
    expect(list.body.services.find((row: { service: string }) => row.service === 'bitwarden').available).toBe(true);
    const sync = await request(app).post('/recommended-services/bitwarden/sync').set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').send({});
    expect(sync.status).toBe(409);
    expect(sync.body.error).toBe('not-granted-here');
    const noCopy = await request(app).post('/recommended-services/jev/sync').set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').send({});
    expect(noCopy.status).toBe(409);
    expect(noCopy.body.error).toBe('no-copy-for-this-service');
    // The page counts what would be copied through the real vault and config; the names need the PIN (SEC-129).
    const page = await request(app).get('/recommended-services/bitwarden/confirm');
    if (page.status === 200) { expect(typeof page.body.copiesCount).toBe('number'); expect(page.body.copies).toBeUndefined(); }
    else expect(page.body.error).toBe('no-owner');
  });

  it('the GitHub backup recipe is available on a fleet agent through the real wiring, and its push stops at the missing yes', async () => {
    const { server } = boot(true);
    const app = server.getApp();
    const list = await request(app).get('/recommended-services').set('Authorization', `Bearer ${AUTH}`);
    expect(list.body.services.find((row: { service: string }) => row.service === 'github-state-backup')).toMatchObject({ available: true, choice: 'unset' });
    // The push route is wired (past "no-recipe") and stops at the missing yes; nothing reaches GitHub without one.
    const sync = await request(app).post('/recommended-services/github-state-backup/sync').set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').send({});
    expect(sync.status).toBe(409);
    expect(sync.body.error).toBe('not-granted-here');
    // The confirm page is the public yes/no surface; with no verified owner on this bare server it stops at that, never at "not available".
    const page = await request(app).get('/recommended-services/github-state-backup/confirm');
    expect([200, 409]).toContain(page.status);
    if (page.status === 409) expect(page.body.error).toBe('no-owner');
    else { expect(page.body.copies).toBeUndefined(); expect(page.body.copiesCount).toBeUndefined(); }
  });

  it('the offer of the online copy names the conversations, and a push says when nobody can tell who reads the address', async () => {
    const { server } = boot(true, { git: { enabled: true, branch: 'main', remote: 'git@garden-shed:other.git' } });
    const app = server.getApp();
    const as = (r: request.Test) => r.set('Authorization', `Bearer ${AUTH}`);
    const list = await as(request(app).get('/recommended-services'));
    expect(list.body.services.find((row: { service: string }) => row.service === 'github-state-backup').dataLeaves).toContain('conversations and chat attachments');
    const root = dirs[dirs.length - 1];
    new GitStateManager(path.join(root, '.instar')).init();
    // A made-up ssh that runs Git's own receiving end in the test folder: nothing goes over a network.
    SafeGitExecutor.run(['init', '-q', '--bare', '-b', 'main', path.join(root, 'other.git')], { cwd: root, operation: 'tests/e2e/recommended-services-alive.test.ts' });
    fs.writeFileSync(path.join(root, 'ssh.sh'), `for last; do :; done; cd '${root}' && eval "$last"\n`);
    vi.stubEnv('GIT_SSH_COMMAND', `sh '${path.join(root, 'ssh.sh')}'`);
    vi.stubEnv('GIT_SSH_VARIANT', 'simple');
    const push = (body: object) => as(request(app).post('/git/push').send(body));
    try {
      expect((await push({})).status).toBe(428);
      const fresh = await push({ force: true });
      expect(fresh.status).toBe(500);
      expect(fresh.body.error).toContain('The owner has to be asked first');
      // The last copy went there: the note says so, and it stands there.
      SafeGitExecutor.run(['push', '-q', path.join(root, 'other.git'), 'HEAD:refs/heads/main'], { cwd: path.join(root, '.instar'), operation: 'tests/e2e/recommended-services-alive.test.ts' });
      (await import('../../src/core/backupPlaceQuestion.js')).noteSent(path.join(root, '.instar'), 'git@garden-shed:other.git', false);
      expect((await push({ force: true })).body).toEqual({ pushed: true, firstPush: true, notice: expect.stringContaining('could not be verified who can read') });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('the voice transcription recipe is available on a fleet agent through the real wiring, and its key route stops at the missing yes', async () => {
    const { server } = boot(true);
    const app = server.getApp();
    const list = await request(app).get('/recommended-services').set('Authorization', `Bearer ${AUTH}`);
    expect(list.body.services.find((row: { service: string }) => row.service === 'voice-transcription')).toMatchObject({ available: true, choice: 'unset' });
    const key = await request(app).post('/recommended-services/voice-transcription/key')
      .set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').type('text/plain').send('gsk_example');
    expect(key.status).toBe(409);
    expect(key.body.error).toBe('not-granted-here');
  });

  it('the second AI subscription recipe is available through the real wiring, and its server step stops at the missing yes', async () => {
    const { server } = boot(true, { monitoring: { promptGate: { ownerId: 42 } } });
    const app = server.getApp();
    const page = await request(app).get('/recommended-services/second-ai-door/confirm');
    expect(page.status).toBe(200);
    expect(page.body.reviewProvider).toBe(true);
    expect(page.body.reviewId).toBeUndefined();
    const list = await request(app).get('/recommended-services').set('Authorization', `Bearer ${AUTH}`);
    expect(list.body.services.find((row: { service: string }) => row.service === 'second-ai-door')).toMatchObject({ available: true, choice: 'unset' });
    const sync = await request(app).post('/recommended-services/second-ai-door/sync').set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').send({});
    expect(sync.status).toBe(409);
    expect(sync.body.error).toBe('not-granted-here');
  });

  it('the Telegram recipe, proven live 2026-11-09, is available on a fleet agent through the real wiring', async () => {
    const { server } = boot(true);
    const app = server.getApp();
    const list = await request(app).get('/recommended-services').set('Authorization', `Bearer ${AUTH}`);
    expect(list.body.services.find((row: { service: string }) => row.service === 'telegram').available).toBe(true);
    const key = await request(app).post('/recommended-services/telegram/key')
      .set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').set('X-Telegram-Chat-Id', '-1001234567').type('text/plain').send('123456789:' + 'A'.repeat(35));
    expect(key.status).toBe(409);
    expect(key.body.error).toBe('not-granted-here');
  });

  it('the Cloudflare recipe, proven live 2026-11-16, is available on a fleet agent through the real wiring', async () => {
    const { server } = boot(true);
    const app = server.getApp();
    const list = await request(app).get('/recommended-services').set('Authorization', `Bearer ${AUTH}`);
    expect(list.body.services.find((row: { service: string }) => row.service === 'cloudflare-domain').available).toBe(true);
    const key = await request(app).post('/recommended-services/cloudflare-domain/key')
      .set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').type('text/plain').send(JSON.stringify({ token: 'cf-test', hostname: 'agent.example.com' }));
    expect(key.status).toBe(409);
    expect(key.body.error).toBe('not-granted-here');
  });

  it('an agent proving a recipe (a throwaway under a temp folder) reaches it through the real wiring, beside the proven ones', async () => {
    const { server } = boot(true, { recommendedServices: { provingRecipes: ['tailscale-v1'] } });
    const app = server.getApp();
    const list = await request(app).get('/recommended-services').set('Authorization', `Bearer ${AUTH}`);
    expect(list.status).toBe(200);
    expect(list.body.offersLive).toBe(false);
    expect(list.body.services.filter((row: { available: boolean }) => row.available).map((row: { service: string }) => row.service)).toEqual(['tailscale', 'cloudflare-domain', 'telegram', 'jev', 'bitwarden', 'github-state-backup', 'second-ai-door', 'voice-transcription', 'email']);
    // The recipe is wired: verify gets past "no-recipe" and stops at the missing yes.
    const verify = await request(app).post('/recommended-services/tailscale/verify').set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').send({});
    expect(verify.status).toBe(409);
    expect(verify.body.error).toBe('not-granted-here');
    const key = await request(app).post('/recommended-services/tailscale/key')
      .set('Authorization', `Bearer ${AUTH}`).set('X-Instar-Request', '1').type('text/plain').send('tskey-auth-example');
    expect(key.status).toBe(409);
  });

  it.each([
    ['an agent created before the offer, nothing set', {}, false, 0],
    ['a new agent with the switch set to false', { recommendedServices: { reoffers: { enabled: false } } }, true, 0],
    ['a new agent, nothing set', {}, true, 1],
  ] as const)('re-offers (rollout step 4), a voice note nothing can read: %s', async (_what, settings, isNew, count) => {
    const { makeLedger } = boot(true, { monitoring: { promptGate: { ownerId: 42 } }, ...settings }, (d) => { if (isNew) markNewAgent(d); });
    makeLedger(() => new Date(Date.now() - 1000)).recordNo({ service: 'voice-transcription', shutdown: 'none', reason: 'cost', origin: 'first-offer' });
    reportVoiceUnreadable('telegram');
    expect(makeLedger().reofferRows()).toHaveLength(count);
  });

  it('with recommendedServices.reoffers.enabled, the real voice-unreadable source reaches the real ledger, and the no stands', async () => {
    const { makeLedger } = boot(true, { monitoring: { promptGate: { ownerId: 42 } }, recommendedServices: { reoffers: { enabled: true } } });
    makeLedger().recordNo({ service: 'voice-transcription', shutdown: 'none', reason: 'cost', origin: 'first-offer' });
    await new Promise((r) => setTimeout(r, 5));
    reportVoiceUnreadable('telegram');
    reportVoiceUnreadable('telegram');
    const rows = makeLedger().reofferRows('42');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ service: 'voice-transcription', kind: 'voice-unreadable', state: 'event', evidenceRef: 'telegram' });
    expect(makeLedger().effective('voice-transcription').choice).toBe('no');
  });

  it('secret-lost: at start, a secret the loaded config still points at is recorded once through the real wiring; dark when off', async () => {
    const lost = { voiceTranscription: { apiKey: { secret: true } } };
    const off = boot(true, { monitoring: { promptGate: { ownerId: 42 } }, ...lost });
    await new Promise((r) => setTimeout(r, 50));
    expect(off.makeLedger().reofferRows()).toEqual([]);
    const on = boot(true, { monitoring: { promptGate: { ownerId: 42 } }, recommendedServices: { reoffers: { enabled: true } }, ...lost });
    await new Promise((r) => setTimeout(r, 50));
    const rows = on.makeLedger().reofferRows('42');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ service: 'bitwarden', kind: 'secret-lost', state: 'event', evidenceRef: 'boot' });
    expect(on.makeLedger().effective('bitwarden').choice).toBe('unset');
  });

  it('state-loss-risk: a restore marker on a single machine is read once at start through the real wiring and cleared', async () => {
    let stateDir = '';
    const on = boot(true, { monitoring: { promptGate: { ownerId: 42 } }, recommendedServices: { reoffers: { enabled: true } } }, (d) => { stateDir = d; writeRestoreMarker(d, 'snap-e2e'); });
    await waitFor(() => readRestoreMarker(stateDir) === null && on.makeLedger().reofferRows('42').length > 0);
    expect(readRestoreMarker(stateDir)).toBeNull();
    const rows = on.makeLedger().reofferRows('42');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ service: 'github-state-backup', kind: 'state-loss-risk', state: 'event', evidenceRef: 'restore' });
  });

  it('address-repeatedly-down: three tunnel give-ups through the real wiring record one Tailscale problem', async () => {
    const tunnel = Object.assign(new EventEmitter(), { url: null, getExternalUrl: () => null });
    let stateDir = '';
    const on = boot(true, { monitoring: { promptGate: { ownerId: 42 } }, recommendedServices: { reoffers: { enabled: true } } }, (d) => { stateDir = d; }, tunnel);
    // A start where the address never came up, with three retry loops: not an outage.
    tunnel.emit('lifecycle', { from: 'idle', to: 'starting' });
    tunnel.emit('lifecycle', { from: 'starting', to: 'exhausted' });
    for (let i = 0; i < 3; i++) {
      tunnel.emit('lifecycle', { from: 'exhausted', to: 'starting' });
      tunnel.emit('lifecycle', { from: 'starting', to: 'exhausted' });
    }
    expect(fs.existsSync(path.join(stateDir, 'state', 'recommended-service-setup', 'address-outages.json'))).toBe(false);
    // Three real outages, each after the address was up (direct, then relay, then direct), the first with its retries.
    const upThenDown = [
      [['exhausted', 'starting'], ['starting', 'active'], ['active', 'retrying'], ['retrying', 'exhausted'], ['exhausted', 'starting'], ['starting', 'exhausted']],
      [['exhausted', 'starting'], ['starting', 'awaiting-consent'], ['awaiting-consent', 'relay-active'], ['relay-active', 'exhausted']],
      [['exhausted', 'starting'], ['starting', 'active'], ['active', 'retrying'], ['retrying', 'exhausted']],
    ];
    for (const [k, moves] of upThenDown.entries()) {
      for (const [from, to] of moves) tunnel.emit('lifecycle', { from, to });
      if (k < 2) expect(on.makeLedger().reofferRows('42')).toHaveLength(0);
    }
    const rows = on.makeLedger().reofferRows('42');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ service: 'tailscale', kind: 'address-repeatedly-down', state: 'event', evidenceRef: 'tunnel' });
  });

  it('provider-exhausted: the regular check reads the supplied subscription pool and starts counting an outage of every door', async () => {
    let stateDir = '';
    const pool = { list: () => [{ id: 'a1', framework: 'claude-code', status: 'rate-limited', configHome: '/tmp/x' }], get: () => null };
    boot(true, { enabledFrameworks: ['claude-code'], monitoring: { promptGate: { ownerId: 42 } }, recommendedServices: { reoffers: { enabled: true } } }, (d) => { stateDir = d; }, undefined, { subscriptionPool: pool });
    const file = path.join(stateDir, 'state', 'recommended-service-setup', 'doors-down.json');
    await waitFor(() => fs.existsSync(file));
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(typeof state.downSince).toBe('number');
    expect(state).toMatchObject({ counted: false, episodes: [] });
  });

  it('refuses to surface a retired offer', async () => {
    const { server } = boot(true);
    const res = await request(server.getApp()).post('/features/git-backup/surface').set('Authorization', `Bearer ${AUTH}`).send({ trigger: 't' });
    expect(res.status).toBe(409);
  });
});
