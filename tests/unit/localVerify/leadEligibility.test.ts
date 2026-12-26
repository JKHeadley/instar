// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { isInstarSourceCheckout, mayLeadTestLine } from '../../../src/localVerify/leadEligibility.js';
import { isAnalyzableGreenPrRepo } from '../../../src/monitoring/greenPrAutomergeWiring.js';

const PEERS = [{ machineId: 'm_tester', url: 'http://127.0.0.1:1' }];
let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lead-eligibility-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'leadEligibility.test.ts' }); });
function makeCheckout(): void {
  fs.mkdirSync(path.join(dir, '.git'));
  fs.mkdirSync(path.join(dir, 'scripts'));
  fs.writeFileSync(path.join(dir, 'scripts', 'safe-merge.mjs'), '// marker\n');
}

describe('mayLeadTestLine', () => {
  it('a source checkout may lead whatever the lead at start and the list of test machines say (as before)', () => {
    makeCheckout();
    expect(isInstarSourceCheckout(dir)).toBe(true);
    expect(mayLeadTestLine(dir)).toBe(true);
    expect(mayLeadTestLine(dir, { leading: false, peers: undefined })).toBe(true);
  });

  it('without a checkout it may lead only when it led at start AND has a test machine', () => {
    expect(mayLeadTestLine(dir, { leading: true, peers: PEERS })).toBe(true);
    expect(mayLeadTestLine(dir, { leading: false, peers: PEERS })).toBe(false);
    expect(mayLeadTestLine(dir, { leading: true, peers: [] })).toBe(false);
    expect(mayLeadTestLine(dir, { leading: true, peers: undefined })).toBe(false);
    expect(mayLeadTestLine(dir)).toBe(false);
  });

  it('a list of test machines that is not a list counts as none', () => {
    for (const peers of [null, 'm_tester', { length: 1 }, true]) expect(mayLeadTestLine(dir, { leading: true, peers })).toBe(false);
  });

  it('half a checkout is no checkout', () => {
    fs.mkdirSync(path.join(dir, '.git'));
    expect(isInstarSourceCheckout(dir)).toBe(false);
    expect(mayLeadTestLine(dir, { leading: false, peers: PEERS })).toBe(false);
  });
});

describe('the merge watcher asks the same question', () => {
  it('needs the installed safe-merge as well, with and without a checkout', () => {
    const installed = path.join(dir, 'installed-safe-merge.mjs');
    const lead = { leading: true, peers: PEERS };
    expect(isAnalyzableGreenPrRepo(dir, installed, lead)).toBe(false);
    fs.writeFileSync(installed, '// installed\n');
    expect(isAnalyzableGreenPrRepo(dir, installed, lead)).toBe(true);
    expect(isAnalyzableGreenPrRepo(dir, installed, { ...lead, leading: false })).toBe(false);
    expect(isAnalyzableGreenPrRepo(dir, installed)).toBe(false);
  });
});

describe('server.ts hands the same answer to all three builders', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'commands', 'server.ts'), 'utf8');
  it('reads the role at start and the configured test machines once', () => {
    expect(src.match(/const testLineLead = \{ leading: bootAwake, peers: /g)).toHaveLength(1);
  });
  it.each([
    ['the merge watcher', /isAnalyzableGreenPrRepo\(repoPath, safeMergePath, testLineLead\)/],
    ['the verifier', /buildLocalVerifyService\(\{[\s\S]{0,900}?\n\s+lead: testLineLead,/],
    ['the status loop', /buildStatusReconciler\(\{[\s\S]{0,300}?\n\s+lead: testLineLead,/],
  ])('%s', (_name, call) => { expect(src).toMatch(call); });
});
