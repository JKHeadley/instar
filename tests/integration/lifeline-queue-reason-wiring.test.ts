import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('lifeline queue reason wiring', () => {
  it('classifies healthy handoff failures separately from verified outages', () => {
    const source = fs.readFileSync(path.resolve('src/lifeline/TelegramLifeline.ts'), 'utf8');
    expect(source.match(/queueReason: 'healthy-forward-failed'/g)?.length).toBeGreaterThanOrEqual(1);
    expect(source.match(/queueReason: 'server-unhealthy'/g)?.length).toBeGreaterThanOrEqual(1);
    // Each media path uses the captured verdict for both persistence and ACK policy.
    expect(source.match(/const reason = this\.supervisor\.healthy && this\.outageStartedAt === undefined \? 'healthy-forward-failed' : 'server-unhealthy';/g)?.length).toBe(2);
    expect(source.match(/queueReason: reason,/g)?.length).toBe(2);
    expect(source).toContain("acknowledgeQueued(topicId, 'photo', msg.message_id, reason)");
    expect(source).toContain("acknowledgeQueued(topicId, 'file', msg.message_id, reason)");
    expect(source).toContain('buildQueueDeliveryNotices(counts)');
  });
});
