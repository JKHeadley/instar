// safe-fs-allow: isolated verifier identity fixture removed in finally.
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { computeVerifierVersion, localImportGraph } from '../../src/localVerify/verifierVersion.js';
import { loadTrainParser } from '../../src/localVerify/trainParser.js';
import { evaluateSkipRatchet } from '../../src/localVerify/skipRatchet.js';

it('the train parser detects a skipped test and its version pin changes verifier identity', () => {
  const { parser } = loadTrainParser();
  const changed = [{ path: 'tests/unit/x.test.ts', base: "it('x', () => {})", head: "it.skip('x', () => {})" }];
  expect(evaluateSkipRatchet(changed, parser).skipsAdded).toBe(true);
  const source = path.resolve('src/localVerify/trainParser.ts');
  expect(localImportGraph([path.resolve('src/localVerify/runVerifyMain.ts')])).toContain(source);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'train-fingerprint-'));
  try {
    fs.writeFileSync(path.join(dir, 'runVerifyMain.js'), "import './trainParser.js';");
    const pin = path.join(dir, 'trainParser.ts');
    const text = fs.readFileSync(source, 'utf8');
    fs.writeFileSync(pin, text);
    const before = computeVerifierVersion(dir, 'policy');
    fs.writeFileSync(pin, text.replace("'5.9.3'", "'5.9.4'"));
    expect(computeVerifierVersion(dir, 'policy')).not.toBe(before);
  } finally {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'train-parser-test-integration-cleanup' });
  }
});
