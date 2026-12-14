import { describe, expect, it } from 'vitest';
import { createGoalRealignmentDeliver, goalRealignmentNote } from '../../src/monitoring/goalRealignmentDeliver.js';
import type { AlignmentVerdictRecord } from '../../src/monitoring/GoalRealignment.js';

const record = {
  schemaVersion: 1, topicId: 42, runId: 'r1', at: '2026-12-13T00:00:00Z', verdict: 'drifting', confidence: 0.8,
  reason: 'working on the dashboard, not the asked migration', unaddressedPriorityIds: ['p1'], digestPriorityCount: 1,
  digestHash: 'd', focusHash: 'f', reviewInputHash: 'i', promptId: 'x', model: 'fast', disposition: 'live',
} as AlignmentVerdictRecord;

describe('createGoalRealignmentDeliver', () => {
  it('injects one first-party note into the topic\'s own live session', () => {
    const calls: Array<{ name: string; text: string; source: string }> = [];
    const deliver = createGoalRealignmentDeliver({
      getSessionForTopic: (t) => (t === 42 ? 'sess-42' : null),
      isSessionAlive: () => true,
      injectMessage: (name, text, opts) => { calls.push({ name, text, source: opts.firstParty.source }); },
    });
    expect(deliver(record, ['finish the migration'])).toBe(true);
    expect(calls).toEqual([{ name: 'sess-42', text: goalRealignmentNote(record, ['finish the migration']), source: 'goal-realignment' }]);
    expect(calls[0].text).toContain('Do not message the operator');
    expect(calls[0].text).toContain('- finish the migration');
  });

  it('skips, without injecting, when the topic has no session or its session is dead', () => {
    const calls: string[] = [];
    const inject = (name: string) => { calls.push(name); };
    expect(createGoalRealignmentDeliver({ getSessionForTopic: () => null, isSessionAlive: () => true, injectMessage: inject })(record, [])).toBe(false);
    expect(createGoalRealignmentDeliver({ getSessionForTopic: () => 'sess-42', isSessionAlive: () => false, injectMessage: inject })(record, [])).toBe(false);
    expect(calls).toEqual([]);
  });
});
