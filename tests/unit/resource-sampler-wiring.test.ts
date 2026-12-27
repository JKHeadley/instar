/**
 * Wiring-integrity guards for the per-agent ResourceLedger Phase B (CPU/memory
 * ResourceSampler).
 *
 * W1 (constructed iff enabled): AgentServer must construct + start the sampler
 *   behind the developmentAgent dark-feature gate (live on dev agents, dark on
 *   the fleet), and stop it on shutdown. Source-level assertions guard against
 *   the "shipped inert" failure mode (compiles but never wired in).
 * W3 (off the hot path / fail-open): a sampling error never throws out of tick.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ResourceLedger } from '../../src/monitoring/ResourceLedger.js';
import { ResourceSampler } from '../../src/monitoring/ResourceSampler.js';

const AGENT_SERVER_SRC = fs.readFileSync(path.join(process.cwd(), 'src/server/AgentServer.ts'), 'utf-8');
const SESSION_MANAGER_SRC = fs.readFileSync(path.join(process.cwd(), 'src/core/SessionManager.ts'), 'utf-8');

describe('W1 — ResourceSampler is constructed behind the developmentAgent gate and wired in', () => {
  it('AgentServer imports + constructs + starts ResourceSampler', () => {
    expect(AGENT_SERVER_SRC).toContain("from '../monitoring/ResourceSampler.js'");
    expect(AGENT_SERVER_SRC).toContain('new ResourceSampler({');
    expect(AGENT_SERVER_SRC).toMatch(/this\.resourceSampler\.start\(\)/);
  });

  it('gates sampling on the developmentAgent standard (via the resolveDevAgentGate funnel)', () => {
    // The gate: sampling resolves to ON for dev agents, dark on the fleet —
    // now through the resolveDevAgentGate funnel (DEV-AGENT-DARK-GATE-CONFORMANCE-SPEC)
    // rather than a hand-rolled `?? !!developmentAgent`.
    expect(AGENT_SERVER_SRC).toMatch(/resolveDevAgentGate\(\s*rlCfg\?\.enabled,\s*options\.config\s*\)/);
  });

  it('hands the sampler the REAL session-pid source (not a no-op stub)', () => {
    expect(AGENT_SERVER_SRC).toContain('getRunningSessionPanePids');
    // SessionManager actually implements it (read-only pane-pid resolver).
    expect(SESSION_MANAGER_SRC).toContain('getRunningSessionPanePids()');
  });

  it('stops the sampler on shutdown (no leaked timer)', () => {
    expect(AGENT_SERVER_SRC).toMatch(/this\.resourceSampler\.stop\(\)/);
  });
});

describe('W3 — ResourceSampler is fail-open', () => {
  let ledger: ResourceLedger | null = null;
  let sampler: ResourceSampler | null = null;
  afterEach(() => { sampler?.stop(); ledger?.close(); ledger = null; sampler = null; });

  it('off the hot path / fail-open — a throwing OS seam never escapes tick()', async () => {
    ledger = new ResourceLedger({ dbPath: ':memory:' });
    sampler = new ResourceSampler({
      ledger,
      getSessionPids: () => { throw new Error('boom'); },
      now: () => 1000,
      cpuUsageFn: () => { throw new Error('cpu boom'); },
      memoryUsageFn: () => { throw new Error('mem boom'); },
      samplePidsFn: async () => { throw new Error('ps boom'); },
      onError: () => {},
    });
    sampler.start();
    await expect(sampler.tick()).resolves.toBeUndefined();
  });
});
