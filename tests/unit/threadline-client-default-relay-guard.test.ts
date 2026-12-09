/**
 * A standalone SDK user who builds a ThreadlineClient without `acquireAllowed`
 * keeps today's behaviour on a machine with no policy files, and is refused on
 * an enrolled machine. There is no silent always-allow default.
 * Spec: docs/specs/threadline-machine-local-pairing-policy.md (enforcement item 3).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ThreadlineClient } from '../../src/threadline/client/ThreadlineClient.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OP = 'tests/unit/threadline-client-default-relay-guard.test.ts';

function guardOf(client: ThreadlineClient): () => boolean {
  return (client as unknown as { config: { acquireAllowed: () => boolean } }).config.acquireAllowed;
}

describe('ThreadlineClient default relay guard', () => {
  let stateDir: string;

  beforeEach(() => {
    stateDir = fs.realpathSync(fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'instar-tlc-guard-')));
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: `${OP}:cleanup` });
  });

  it('allows the relay on a machine with no policy files, and writes nothing', () => {
    const client = new ThreadlineClient({ name: 'sdk-user', stateDir } as never);
    expect(guardOf(client)()).toBe(true);
    expect(fs.existsSync(path.join(stateDir, 'state', 'machine-local'))).toBe(false);
    expect(fs.existsSync(path.join(stateDir, 'machine'))).toBe(false);
  });

  it('refuses the relay on a machine whose policy says never-acquire', () => {
    fs.mkdirSync(path.join(stateDir, 'machine'), { recursive: true });
    fs.writeFileSync(
      path.join(stateDir, 'machine', 'threadline-pairing-policy.json'),
      JSON.stringify({ schema: 1, pairing: 'refuse', relay: 'never-acquire', reason: 'test', setAt: new Date().toISOString() }),
    );
    const client = new ThreadlineClient({ name: 'sdk-user', stateDir } as never);
    expect(guardOf(client)()).toBe(false);
  });

  it('uses an explicit guard when one is passed', () => {
    const client = new ThreadlineClient({ name: 'sdk-user', stateDir, acquireAllowed: () => false } as never);
    expect(guardOf(client)()).toBe(false);
  });
});
