/**
 * A second AI subscription through the routes: a yes starts setup because nothing second is switched on; the
 * session's call switches on a door already signed in; the check passes; a no with switch-off turns that door
 * off for this agent and leaves the machine's sign-in alone.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { RecommendedServicesLedger } from '../../src/recommended/RecommendedServicesLedger.js';
import { RECOMMENDED_SERVICE_CATALOG, type CatalogRow } from '../../src/recommended/catalog.js';
import { readSetupStates } from '../../src/recommended/setupState.js';
import { type RecommendedServiceRouteDeps, registerRecommendedServiceRoutes } from '../../src/server/recommendedServiceRoutes.js';
import { withDoor, withoutDoor, type AiDoorSurface } from '../../src/recommended/aiDoors.js';
import type { MachineKeyLookup, MachineSigner } from '../../src/core/AppRecordSignatures.js';

const { privateKey } = crypto.generateKeyPairSync('ed25519');
const signer: MachineSigner = {
  machineId: () => 'm_a', signerKeyHash: () => 'h',
  sign: (p: string) => ({ machineId: 'm_a', signerKeyHash: 'h', sig: crypto.sign(null, Buffer.from(p), privateKey).toString('base64') }) as ReturnType<MachineSigner['sign']>,
};
const PROVEN: CatalogRow = { ...RECOMMENDED_SERVICE_CATALOG.find((r) => r.id === 'second-ai-door')!, setupRecipe: 'second-door-v1' };
const BASE = '/recommended-services/second-ai-door';

describe('a second AI subscription through the routes', () => {
  let dir: string;
  let ledger: RecommendedServicesLedger;
  let enabled: string[];
  let codexSigned: boolean;
  let added: string[];
  let start: ReturnType<typeof vi.fn>;
  let told: ReturnType<typeof vi.fn>;

  const surface = (): AiDoorSurface => ({
    enabled: () => [...enabled],
    installed: () => true,
    signedIn: async (d) => (d === 'codex-cli' ? (codexSigned ? 'signed-in' : 'signed-out') : 'signed-in'),
    enable: (d) => { const next = withDoor(enabled, d); if (!next) return false; enabled = next; added.push(d); return true; },
    disable: (d) => { if (!added.includes(d)) return false; enabled = withoutDoor(enabled, d); added = added.filter((x) => x !== d); return true; },
  });
  const app = (over: Partial<RecommendedServiceRouteDeps> = {}) => {
    const a = express();
    a.use(express.json());
    const router = express.Router();
    registerRecommendedServiceRoutes(router, {
      ledger: () => ledger, stateDir: dir, owner: () => '42', catalog: [PROVEN], port: 4040,
      checkPin: () => true, checkConfirmPin: () => true, recordApproval: () => undefined,
      openCommitment: () => 'CMT-1', finishCommitment: () => undefined, withdrawCommitment: () => undefined,
      startSetup: start, stopSetup: () => true, sessionForTopic: () => null, isSetupRunning: () => false,
      notifyStuck: async () => true, clearStuck: () => undefined, tellOwner: told,
      readSecret: () => null, writeSecret: () => undefined, deleteSecret: () => undefined,
      aiDoors: surface(),
      ...over,
    });
    a.use(router);
    return a;
  };
  const say = async (a: express.Express, what: 'yes' | 'no', shutdown = false) => {
    const { body } = await request(a).get(`${BASE}/confirm`);
    return request(a).post(`${BASE}/confirm`).set('X-Instar-Request', '1').send({ token: body.token, pin: '1', answer: what, shutdown });
  };

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rec-door-'));
    ledger = new RecommendedServicesLedger({ stateDir: dir, signer, keyLookup: (() => ({ status: 'unknown' })) as unknown as MachineKeyLookup });
    enabled = ['claude-code']; codexSigned = false; added = [];
    start = vi.fn(async () => ({ sessionName: 's-door', topicId: 7 }));
    told = vi.fn();
  });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/recommended-services-second-door.test.ts' }));

  it('yes → setup → the person signs in → check passes → the server lists it → switch-off takes back only that', async () => {
    const a = app();
    expect((await say(a, 'yes')).status).toBe(200);
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    expect(readSetupStates(dir)['second-ai-door']?.absentBeforeSetup).toBe(true);
    let sync = await request(a).post(`${BASE}/sync`).set('X-Instar-Request', '1').send({});
    expect(sync.body.ok).toBe(false);
    expect(enabled).toEqual(['claude-code']);
    codexSigned = true;
    const verify = await request(a).post(`${BASE}/verify`).set('X-Instar-Request', '1').send({});
    expect(verify.body.result).toBe('pass');
    expect(readSetupStates(dir)['second-ai-door']?.signedInBySetup).toBe(true);
    sync = await request(a).post(`${BASE}/sync`).set('X-Instar-Request', '1').send({});
    expect(sync.body.ok).toBe(true);
    expect(enabled).toEqual(['claude-code', 'codex-cli']);

    expect((await say(a, 'no', true)).status).toBe(200);
    await vi.waitFor(() => expect(enabled).toEqual(['claude-code']));
    expect(codexSigned).toBe(true);
    await vi.waitFor(() => expect(told).toHaveBeenCalledWith(expect.stringContaining("taken back out of this agent's settings")));
    // The switch-off forgets the last refresh, so a later yes lists the door again on the next regular check.
    await vi.waitFor(() => expect(readSetupStates(dir)['second-ai-door']?.stopped).toBeTruthy());
    expect(readSetupStates(dir)['second-ai-door']?.lastSyncAt).toBeUndefined();
  });

  it('a second provider the person had listed and signed in before the yes is left as it was by a switch-off', async () => {
    enabled = ['claude-code', 'codex-cli']; codexSigned = true;
    const a = app();
    await say(a, 'yes');
    await vi.waitFor(() => expect(told).toHaveBeenCalledWith(expect.stringContaining('already working')));
    expect(start).not.toHaveBeenCalled();
    await say(a, 'no', true);
    await vi.waitFor(() => expect(readSetupStates(dir)['second-ai-door']?.stopped).toBeTruthy());
    expect(enabled).toEqual(['claude-code', 'codex-cli']);
  });

  it('every AI door down: a yes is carried out by fixed steps with no setup session, then checked', async () => {
    const offers: string[] = [];
    let ran = 0;
    const a = app({
      everyDoorDown: () => true,
      sendOfferList: async (text) => { offers.push(text); return 77; },
      noModelSetup: (service, io) => {
        if (service !== 'second-ai-door') return null;
        ran += 1;
        return (async () => {
          io.tell('To finish adding Codex (ChatGPT), open this link: https://auth.example/device');
          codexSigned = true;
          enabled = [...enabled, 'codex-cli'];
          return { result: 'pass' as const, detail: 'signed in' };
        })();
      },
    });
    expect((await say(a, 'yes')).status).toBe(200);
    await vi.waitFor(() => expect(readSetupStates(dir)['second-ai-door']?.verified?.result).toBe('pass'));
    expect(ran).toBe(1);
    expect(start).not.toHaveBeenCalled();
    expect(offers[0]).toContain('https://auth.example/device');
    expect(readSetupStates(dir)['second-ai-door']?.sessionName).toBeUndefined();
  });

  it('requires a PIN review of the exact existing provider account before enabling it', async () => {
    codexSigned = true;
    let account = 'first@example.invalid';
    const a = app({ everyDoorDown: () => true, doorAccount: () => account });
    const open = async () => (await request(a).get(BASE + '/confirm')).body;
    const reply = (token: string, answer: string, reviewId?: string) => request(a).post(BASE + '/confirm')
      .set('X-Instar-Request', '1').send({ token, answer, reviewId, pin: '1' });
    const first = await open();
    expect(first.reviewProvider).toBe(true);
    expect(JSON.stringify(first)).not.toContain(account);
    expect((await reply(first.token, 'yes')).status).toBe(409);
    const review = (await reply(first.token, 'provider')).body;
    expect(review).toMatchObject({ provider: 'Codex (ChatGPT)', account });
    account = 'second@example.invalid';
    expect((await reply(first.token, 'yes', review.reviewId)).status).toBe(409);
    expect(added).toEqual([]);
    const next = await open();
    const checked = (await reply(next.token, 'provider')).body;
    expect((await reply(next.token, 'yes', checked.reviewId)).status).toBe(200);
    await vi.waitFor(() => expect(added).toEqual(['codex-cli']));
    expect(start).not.toHaveBeenCalled();
  });

  it('cannot verify the chosen provider through the other signed-in candidate', async () => {
    enabled = ['demo-primary'];
    const calls: string[] = [];
    const a = app({
      everyDoorDown: () => true, doorAccount: () => 'chosen@example.invalid',
      aiDoors: { ...surface(), signedIn: async door => {
        calls.push(door);
        return door === 'codex-cli' || calls.length < 3 ? 'signed-in' : 'signed-out';
      } },
    });
    const { body } = await request(a).get(BASE + '/confirm');
    const reply = (answer: string, reviewId?: string) => request(a).post(BASE + '/confirm')
      .set('X-Instar-Request', '1').send({ token: body.token, answer, reviewId, pin: '1' });
    const review = await reply('provider');
    expect(review.body.provider).toBe('Claude');
    expect((await reply('yes', review.body.reviewId)).status).toBe(200);
    await vi.waitFor(() => expect(told).toHaveBeenCalledWith(expect.stringContaining('I could not verify the selected provider')));
    expect(added).toEqual([]);
    expect(enabled).toEqual(['demo-primary']);
    expect(calls).toEqual(['claude-code', 'claude-code', 'claude-code']);
    expect(readSetupStates(dir)['second-ai-door']?.verified?.result).not.toBe('pass');
  });

  it('withholds success when the fixed setup reports success but the recipe cannot verify it', async () => {
    const messages: string[] = [];
    const a = app({
      everyDoorDown: () => true,
      sendOfferList: async text => { messages.push(text); return 55; },
      noModelSetup: async () => ({ result: 'pass', detail: 'Check again' }),
    });
    await say(a, 'yes');
    await vi.waitFor(() => expect(messages).toEqual([expect.stringContaining('could not verify')]));
    expect(readSetupStates(dir)['second-ai-door']?.verified?.result).toBe('fail');
  });

  describe('the saved provider choice', () => {
    let clock: number;
    let tick: () => Promise<void>;
    let account: string | null;
    let down: boolean;
    let probe: AiDoorSurface['signedIn'];
    const state = () => readSetupStates(dir)[PROVEN.id];
    const reopen = (doors = surface()) => {
      clock += 6 * 60_000;
      ledger = new RecommendedServicesLedger({
        stateDir: dir, signer, now: () => new Date(clock),
        keyLookup: (() => ({ status: 'unknown' })) as unknown as MachineKeyLookup,
      });
      return app({
        now: () => clock, everyDoorDown: () => down, doorAccount: () => account,
        onReady: run => { tick = run; }, aiDoors: { ...doors, signedIn: door => probe(door) },
      });
    };
    beforeEach(() => {
      clock = Date.now();
      account = 'selected@example.invalid';
      down = true;
      probe = async () => 'signed-out';
    });
    const approve = async (a: express.Express) => {
      const { body } = await request(a).get(BASE + '/confirm');
      expect(body.reviewProvider).toBe(true);
      const reply = (answer: string, reviewId?: string) => request(a).post(BASE + '/confirm')
        .set('X-Instar-Request', '1').send({ token: body.token, answer, reviewId, pin: '1' });
      const review = await reply('provider');
      expect(review.body.account).toBe(account);
      expect((await reply('yes', review.body.reviewId)).status).toBe(200);
    };
    const interrupted = async () => {
      await approve(reopen());
      await vi.waitFor(() => expect(state()?.attempts).toBe(1));
      expect(JSON.stringify(ledger.all())).not.toContain(account);
      probe = async () => 'signed-in';
    };
    const expectReview = async () => {
      reopen();
      await tick();
      reopen();
      await tick();
      expect(state()?.verified?.result).not.toBe('pass');
      expect(added).toEqual([]);
      expect(start).not.toHaveBeenCalled();
      expect(told).toHaveBeenCalledTimes(1);
      expect(told).toHaveBeenCalledWith(expect.stringContaining('review'));
    };

    it('keeps a refusal after the second provider offer across restart', async () => {
      expect((await say(reopen(), 'no')).status).toBe(200);
      reopen();
      await tick();
      expect(ledger.effective(PROVEN.id).choice).toBe('no');
      expect(added).toEqual([]);
      expect(told).not.toHaveBeenCalled();
    });

    it('rejects another signed-in provider after pool recovery', async () => {
      enabled = ['demo-primary'];
      await interrupted();
      down = false;
      probe = async door => door === 'codex-cli' ? 'signed-in' : 'signed-out';
      await expectReview();
    });

    it('rejects a different account after pool recovery until a new review', async () => {
      await interrupted();
      down = false;
      account = 'changed@example.invalid';
      await expectReview();
      await approve(reopen());
      await vi.waitFor(() => expect(state()?.verified?.result).toBe('pass'));
      expect(added).toEqual(['codex-cli']);
    });

    it('asks once when the account changes during the outage', async () => {
      await interrupted();
      account = 'changed@example.invalid';
      await expectReview();
    });

    it('asks once when the primary changes during the outage', async () => {
      await interrupted();
      enabled = ['codex-cli'];
      await expectReview();
    });

    const waitForRead = async () => {
      await interrupted();
      probe = async () => 'unknown';
      reopen();
      await tick();
      expect(state()?.attempts).toBe(2);
      expect(state()?.held).not.toBe(true);
      expect(state()?.verified?.result).not.toBe('pass');
      expect(added).toEqual([]);
      expect(told).not.toHaveBeenCalled();
      expect(start).not.toHaveBeenCalled();
    };

    it('waits through a temporary unknown and resumes only the unchanged account', async () => {
      await waitForRead();
      probe = async () => 'signed-in';
      reopen();
      await tick();
      expect(added).toEqual([]);
      expect(told).not.toHaveBeenCalled();
      reopen();
      await tick();
      expect(added).toEqual(['codex-cli']);
      expect(state()?.verified?.result).toBe('pass');
      expect(told).toHaveBeenCalledTimes(1);
      expect(told).toHaveBeenCalledWith(expect.stringContaining('enabled and verified'));
    });

    it('requires one review if the account changes during an unknown wait', async () => {
      await waitForRead();
      account = 'other@example.invalid';
      probe = async () => 'signed-in';
      clock += 10 * 60_000;
      await expectReview();
    });

    it('stops silently when the grant is withdrawn during an unknown wait', async () => {
      await waitForRead();
      ledger.recordNo({ service: PROVEN.id, origin: 'owner-surface', reason: 'none', shutdown: 'none' });
      probe = async () => 'signed-in';
      clock += 10 * 60_000;
      reopen();
      await tick();
      expect(added).toEqual([]);
      expect(state()?.verified?.result).not.toBe('pass');
      expect(told).not.toHaveBeenCalled();
      expect(start).not.toHaveBeenCalled();
    });

    it('asks once after exhausting bounded unknown retries', async () => {
      await waitForRead();
      clock += 10 * 60_000;
      reopen();
      await tick();
      expect(state()?.attempts).toBe(3);
      expect(told).not.toHaveBeenCalled();
      await expectReview();
    });

    it.each([2, 3])('defers unknown probe %i without leaving a newly added provider enabled', async index => {
      await interrupted();
      let checks = 0;
      probe = async () => ++checks === index ? 'unknown' : 'signed-in';
      reopen();
      await tick();
      expect(checks).toBe(index);
      expect(enabled).toEqual(['claude-code']);
      expect(state()?.attempts).toBe(2);
      expect(state()?.verified?.result).not.toBe('pass');
      expect(told).not.toHaveBeenCalled();
    });

    it('resumes the unchanged reviewed account while the pool is down', async () => {
      await interrupted();
      reopen();
      await tick();
      expect(added).toEqual(['codex-cli']);
      expect(state()?.verified?.result).toBe('pass');
      expect(told).toHaveBeenCalledWith(expect.stringContaining('enabled and verified'));
    });

    it('requires a fresh review for a grant with no saved choice', async () => {
      ledger.recordYes({ service: PROVEN.id, origin: 'person-asked', offerTextHash: 'old', grantMachine: 'm_a', principal: '42' });
      down = false;
      probe = async () => 'signed-in';
      await expectReview();
    });

    it('checks the account again after waiting to switch on the provider', async () => {
      await interrupted();
      down = false;
      let checks = 0;
      probe = async () => {
        await Promise.resolve();
        if (++checks === 2) account = 'swapped@example.invalid';
        return 'signed-in';
      };
      await expectReview();
      expect(checks).toBe(2);
    });

    for (const change of ['account change', 'withdrawal'] as const) {
      for (const verdict of ['signed-in', 'unknown'] as const) {
        for (const existing of [false, true]) {
          it(`leaves both provider lists unchanged on ${change} during probe 3 (${verdict}, already enabled: ${existing})`, async () => {
            if (existing) enabled = ['claude-code', 'codex-cli'];
            await interrupted();
            down = false;
            const original = [...enabled];
            let saved = [...original];
            const doors = surface();
            const enable = vi.fn((door: Parameters<AiDoorSurface['enable']>[0]) => {
              const changed = doors.enable(door);
              saved = [...enabled];
              return changed;
            });
            const disable = vi.fn(doors.disable);
            let checks = 0;
            let atFinalProbe: string[] | undefined;
            probe = async () => {
              if (++checks !== 3) return 'signed-in';
              atFinalProbe = [...enabled];
              await Promise.resolve();
              if (change === 'account change') account = 'swapped@example.invalid';
              else ledger.recordNo({ service: PROVEN.id, origin: 'owner-surface', reason: 'none', shutdown: 'none' });
              return verdict;
            };
            reopen({ ...doors, enable, disable });
            await tick();
            expect(checks).toBe(3);
            expect(atFinalProbe).toEqual(original);
            expect(enable).not.toHaveBeenCalled();
            expect(disable).not.toHaveBeenCalled();
            expect(enabled).toEqual(original);
            expect(saved).toEqual(original);
            expect(added).toEqual([]);
            expect(state()?.verified?.result).not.toBe('pass');
            if (change === 'withdrawal') expect(told).not.toHaveBeenCalled();
            else {
              expect(told).toHaveBeenCalledTimes(1);
              expect(told).toHaveBeenCalledWith(expect.stringContaining('review'));
            }
          });
        }
      }
    }

    it('rejects a withdrawn grant even if another yes arrives during the check', async () => {
      await interrupted();
      down = false;
      probe = async () => {
        await Promise.resolve();
        ledger.recordNo({ service: PROVEN.id, origin: 'owner-surface', reason: 'none', shutdown: 'none' });
        ledger.recordYes({ service: PROVEN.id, origin: 'person-asked', offerTextHash: 'new', grantMachine: 'm_a', principal: '42' });
        return 'signed-in';
      };
      reopen();
      await tick();
      expect(added).toEqual([]);
      expect(state()?.verified?.result).not.toBe('pass');
      expect(told).not.toHaveBeenCalled();
    });

    it('a replacement yes cannot authorize the previous verification request', async () => {
      await interrupted();
      const a = reopen();
      probe = async () => {
        await Promise.resolve();
        ledger.recordNo({ service: PROVEN.id, origin: 'owner-surface', reason: 'none', shutdown: 'none' });
        ledger.recordYes({ service: PROVEN.id, origin: 'person-asked', offerTextHash: 'new', grantMachine: 'm_a', principal: '42' });
        return 'signed-in';
      };
      const result = await request(a).post(BASE + '/verify').set('X-Instar-Request', '1').send({});
      expect(result.status).toBe(409);
      expect(state()?.verified?.result).not.toBe('pass');
      expect(told).not.toHaveBeenCalled();
    });

    it('requires the new account to be reviewed after a sign-in without a model', async () => {
      account = null;
      const a = app({
        everyDoorDown: () => true, doorAccount: () => account,
        noModelSetup: async () => {
          account = 'new@example.invalid';
          codexSigned = true;
          return { result: 'pass', detail: 'Signed in' };
        },
      });
      await approve(a);
      await vi.waitFor(() => expect(told).toHaveBeenCalledWith(expect.stringContaining('review')));
      expect(added).toEqual([]);
      expect(state()?.verified?.result).not.toBe('pass');
    });

    it('refuses a changed account through both setup session endpoints', async () => {
      await interrupted();
      account = 'other@example.invalid';
      const a = reopen();
      const post = (step: string) => request(a).post(BASE + '/' + step).set('X-Instar-Request', '1').send({});
      expect((await post('sync')).body.ok).not.toBe(true);
      expect((await post('verify')).status).toBe(409);
      expect(added).toEqual([]);
      expect(state()?.verified?.result).not.toBe('pass');
      expect(told).toHaveBeenCalledTimes(1);
    });
  });

  it('with a door up, the yes still goes to a setup session as before', async () => {
    let ran = 0;
    const a = app({ everyDoorDown: () => false, noModelSetup: () => { ran += 1; return null; } });
    await say(a, 'yes');
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    expect(ran).toBe(0);
  });
});
