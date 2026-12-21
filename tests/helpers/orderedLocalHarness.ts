import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { expect } from 'vitest';
import { waitFor } from './setup.js';
import { auth, type LocalFixture } from './orderedPeerHarness.js';
import type { PairOutcome, PairReservation } from '../../src/localVerify/pairCredit.js';

const headers = { 'X-Instar-AgentId': 'echo', Authorization: 'Bearer ' + auth };

export async function localStatus(f: LocalFixture) {
  return (await request(f.coordinator.app).get('/local-verify').set(headers).expect(200)).body;
}

export function accepted(f: LocalFixture, pr: number) {
  return f.coordinator.service.snapshot().peers.reserved.some(r => r.peer === 'm5' && r.pr === pr && r.state === 'accepted');
}

export async function offerFour(f: LocalFixture) {
  // The operator entry and the automatic watcher reach the same ordinary queue.
  const submit = async (pr: number) => {
    const reply = await request(f.coordinator.app).post('/local-verify').set(headers).send({ pr }).expect(202);
    expect(reply.body.ok).toBe(true);
  };
  await submit(1);
  await waitFor(() => accepted(f, 1));
  for (const pr of [2, 3, 4]) await submit(pr);
  await f.coordinator.service.tick();
}

export function outcome(f: LocalFixture): PairOutcome {
  return JSON.parse(fs.readFileSync(path.join(f.journal, 'outcome-1.json'), 'utf8'));
}

export function reservation(f: LocalFixture): PairReservation {
  return JSON.parse(fs.readFileSync(path.join(f.journal, 'reservation-1.json'), 'utf8'));
}
