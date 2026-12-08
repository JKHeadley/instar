import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { JobRunHistory } from '../../../src/scheduler/JobRunHistory.js';

describe('job supervision ledger snapshot', () => {
  it.each(['append', 'rewrite-and-grow', 'replace'] as const)('validates the captured prefix during ledger %s', async change => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'job-supervision-snapshot-'));
    const stat = fs.promises.stat.bind(fs.promises);
    try {
      const history = new JobRunHistory(stateDir);
      const ledger = path.join(stateDir, 'ledger', 'job-runs.jsonl');
      const baseline = '2026-01-02T00:00:00.000Z';
      const row = (runId: string) => JSON.stringify({ runId, runner: 'script', slug: 'probe', startedAt: baseline }) + '\n';
      fs.writeFileSync(ledger, row('before'));
      const statMock = vi.spyOn(fs.promises, 'stat').mockImplementationOnce(async () => {
        if (change === 'append') fs.appendFileSync(ledger, row('after'));
        else if (change === 'rewrite-and-grow') fs.writeFileSync(ledger, row('changed') + row('after'));
        else {
          fs.writeFileSync(`${ledger}.next`, row('replacement'));
          fs.renameSync(`${ledger}.next`, ledger);
        }
        return stat(ledger);
      });
      try {
        const pending = history.supervisionSnapshot(baseline);
        if (change === 'append') {
          statMock.mockImplementationOnce(async () => {
            fs.appendFileSync(ledger, row('after-readback'));
            return stat(ledger);
          });
          expect([...(await pending).keys()]).toEqual(['before']);
        } else {
          await expect(pending).rejects.toThrow('changed during supervision snapshot');
        }
      } finally {
        statMock.mockRestore();
      }
    } finally {
      SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'job supervision snapshot fixture cleanup' });
    }
  });

  it.each([99_999, 100_001])('includes every relevant row from %i distinct runs', async count => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'job-supervision-snapshot-'));
    try {
      const history = new JobRunHistory(stateDir);
      const ledger = path.join(stateDir, 'ledger', 'job-runs.jsonl');
      const baseline = '2026-01-02T00:00:00.000Z';
      const relevant = new Set([0, Math.floor(count / 2), count - 1]);
      const rows = Array.from({ length: count }, (_, i) => ({
        runId: String(i), startedAt: relevant.has(i) ? baseline : '2026-01-01T00:00:00.000Z',
        runner: 'script', slug: 'probe', result: 'pending',
      }));
      const settled = { ...rows[count - 1], result: 'success' };
      fs.writeFileSync(ledger, [...rows, settled].map(row => JSON.stringify(row) + '\n').join(''));
      const snapshot = await history.supervisionSnapshot(baseline);
      expect(new Set(snapshot.keys())).toEqual(new Set([...relevant].map(String)));
      expect(snapshot.get(settled.runId)?.result).toBe('success');
    } finally {
      SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'job supervision snapshot fixture cleanup' });
    }
  });
});
