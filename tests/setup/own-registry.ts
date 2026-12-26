/**
 * An empty machine registry of its own for tests that send to another agent by a plain name with
 * no relay connected. The send route then asks the agent of that name which this machine's
 * registry lists as running (askMissingNeighbour), so with the real registry a made-up name such
 * as "dawn" could reach a real agent. Call it at the top level of the test file.
 * Agent tokens live beside the registry: create one with generateAgentToken, never by a path under HOME.
 */

import { afterAll, beforeAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

export function useOwnRegistry(): void {
  let previous: string | undefined;
  let dir = '';

  beforeAll(() => {
    previous = process.env.INSTAR_TEST_REGISTRY_DIR;
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-own-registry-'));
    process.env.INSTAR_TEST_REGISTRY_DIR = dir;
  });

  afterAll(() => {
    if (previous === undefined) delete process.env.INSTAR_TEST_REGISTRY_DIR;
    else process.env.INSTAR_TEST_REGISTRY_DIR = previous;
    if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/setup/own-registry.ts:cleanup' });
  });
}
