import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { withLocalHelper } from '../helpers/orderedPeerHarness.js';
import { localStatus, offerFour } from '../helpers/orderedLocalHarness.js';
import { waitFor } from '../helpers/setup.js';

describe('local helper admission through the coordinator and peer HTTP routes', () => {
  for (const mode of ['missing-activation', 'wrong-verifier', 'too-long', 'too-short', 'extra-opening',
    'one-predecessor', 'two-predecessors', 'busy', 'low-disk', 'no-signer', 'missing-vacancy'] as const) {
    it('keeps the ordinary worker available and never starts a helper for ' + mode, async () => {
      await withLocalHelper(mode, async f => {
        const { service, seams } = f.coordinator;
        const initial = await localStatus(f);
        expect(initial.peers.configured.map((p: {machineId: string}) => p.machineId)).toEqual(['m5']);
        const unavailable = mode === 'busy' || mode === 'low-disk' || mode === 'no-signer';
        if (mode !== 'missing-vacancy' && !unavailable && mode !== 'one-predecessor' && mode !== 'two-predecessors') {
          expect(initial.peers.pairCredit).toBeUndefined();
        }
        let predictions = 0;
        const predict = seams.predictTrain!;
        seams.predictTrain = async (snapshot, current) => { predictions++; return predict(snapshot, current); };
        await offerFour(f);
        if (unavailable) {
          await waitFor(() => fs.readFileSync(service.auditPath, 'utf8').trim().split('\n').some(line => {
            const row = JSON.parse(line);
            return row.event === 'ordered-credit-refused' && row.reason === 'local-helper-unavailable';
          }));
        }
        const after = await localStatus(f);
        expect(after.peers.reserved).toEqual([expect.objectContaining({ peer: 'm5', pr: 1, state: 'accepted' })]);
        expect(after.peers.pairCredit?.spent ?? 0).toBe(0);
        expect(predictions).toBe(0);
        expect(f.localRuns).toEqual([]);
        expect(f.receipts.map(r => r.body.pr)).toEqual([1]);
        expect(fs.existsSync(path.join(f.journal, 'reservation-1.json'))).toBe(false);
      });
    }, 20_000);
  }
});
