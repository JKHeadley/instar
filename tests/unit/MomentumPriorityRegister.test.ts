import { describe, it, expect } from 'vitest';
import { readPriorities, registerRows } from '../../src/core/MomentumPriorityRegister.js';

const rec = (ck: string, priority: string, physical: number, over: Record<string, unknown> = {}) => ({ data: { recordType: 'project-priority', op: 'put', conversationKey: ck, recordKey: `priority:${ck}`, priority, confirmedBy: 'owner', confirmedAt: '2026-11-28T10:00:00.000Z', hlc: { physical, logical: 0, node: 'm1' }, ...over } });

describe('MomentumPriorityRegister', () => {
  it('reads the newest owner-confirmed priority per project, dropping anything PR 3678 would drop', () => {
    const m = readPriorities([
      rec('telegram:1', 'low', 1), rec('telegram:1', 'high', 2),
      rec('telegram:2', 'urgent', 3), rec('telegram:3', 'high', 4, { confirmedBy: 'agent' }),
      rec('telegram:4', 'high', 5, { recordKey: 'priority:telegram:9' }), rec('telegram:5', 'low', 6, { op: 'delete' }),
    ]);
    expect([...m.keys()]).toEqual(['telegram:1']);
    expect(m.get('telegram:1')!.priority).toBe('high');
  });

  it('accepts every conversation-key form the Chief of Staff store accepts (a Slack project too)', () => {
    const m = readPriorities([rec('slack:T123:C456', 'high', 1)]);
    expect(m.get('slack:T123:C456')?.priority).toBe('high');
  });

  it('a later record of another shape on the same key still wins (a cleared priority never returns)', () => {
    const m = readPriorities([rec('telegram:1', 'high', 1), { data: { recordKey: 'priority:telegram:1', op: 'delete', conversationKey: 'telegram:1', hlc: { physical: 2, logical: 0, node: 'm1' } } }]);
    expect(m.size).toBe(0);
  });

  it('the latest record per key wins first: an invalid or deleted winner drops the key (no older value returns)', () => {
    const m = readPriorities([rec('telegram:1', 'high', 1), rec('telegram:1', 'urgent', 2), rec('telegram:2', 'low', 3), rec('telegram:2', 'low', 4, { op: 'delete' })]);
    expect([...m.keys()]).toEqual([]);
  });

  it('labels rows: set, unrated, and not available yet', () => {
    const projects = [{ conversationKey: 'telegram:1', title: 'A' }, { conversationKey: 'telegram:2', title: 'B' }];
    const m = readPriorities([rec('telegram:1', 'high', 1)]);
    expect(registerRows(projects, m, true).map((r) => r.label)).toEqual(['High (set 2026-11-28)', 'Normal (not set)']);
    expect(registerRows(projects, m, false).map((r) => r.label)).toEqual(['priority not available yet', 'priority not available yet']);
  });
});
