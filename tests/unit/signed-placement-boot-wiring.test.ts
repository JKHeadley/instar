/**
 * signed-helper-placement: the receive-side boot wiring moved out of server.ts (TS2563).
 * Runs the real getter server.ts calls: it builds nothing at boot, builds one receiver on
 * first use, and with the shipped defaults (receiving off) refuses before it reads the
 * session list or writes a ledger file. Dummy values only.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { signedPlacementReceiverOnFirstUse } from '../../src/commands/signedPlacementBootWiring.js';
import type { InstarConfig } from '../../src/core/types.js';

const MINI = 'm_dummy_receiver_0001';
const STUDIO = 'm_dummy_origin_0002';

function setup(config: Partial<InstarConfig> = {}) {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spw-boot-'));
  const calls = { listSessions: 0, loadSigningKey: 0 };
  const getter = signedPlacementReceiverOnFirstUse({
    config: { projectName: 'dummy-agent', stateDir, port: 1, authToken: 'dummy-token', ...config } as InstarConfig,
    meshSelfId: MINI,
    meshIdMgr: { loadSigningKey: () => { calls.loadSigningKey++; return 'dummy-key'; } },
    state: { listSessions: () => { calls.listSessions++; return []; } } as never,
  });
  return { stateDir, calls, getter };
}

describe('signedPlacementReceiverOnFirstUse (server.ts boot wiring)', () => {
  it('builds nothing at boot and one receiver on first use, reused after', () => {
    const { stateDir, calls, getter } = setup();
    expect(calls).toEqual({ listSessions: 0, loadSigningKey: 0 });
    const a = getter();
    expect(getter()).toBe(a);
    expect(calls).toEqual({ listSessions: 0, loadSigningKey: 0 });
    expect(fs.existsSync(path.join(stateDir, 'state', 'helper-placement-requests.json'))).toBe(false);
  });

  it('with receiving off (no placement config) refuses signed-placement-off, admits nothing and writes no ledger', async () => {
    const { stateDir, calls, getter } = setup();
    const answer = await getter().handle({ requestId: 'r-dummy', name: 'h-dummy', prompt: 'p' }, STUDIO);
    expect(answer).toMatchObject({ ok: false, status: 'refused', code: 'signed-placement-off' });
    // (A parseable command's refusal may be signed; the dummy key fails to sign and the answer stays a refusal.)
    expect(calls.listSessions).toBe(0);
    expect(fs.existsSync(path.join(stateDir, 'state', 'helper-placement-requests.json'))).toBe(false);
  });
});
