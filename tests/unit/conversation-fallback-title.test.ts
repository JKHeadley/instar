import { describe, it, expect } from 'vitest';
import { topicNameMap, sessionTopicName } from '../../dashboard/console/topic-names.js';

describe('conversation titles during an upgrade', () => {
  it('a project fallback from an older server cannot override the session name', () => {
    const names = topicNameMap({ ok: true, data: {
      topics: [{ topicId: 2, topicName: 'Lifeline' }],
      fallbacks: [{ topicId: 8, title: 'Library project', source: 'project' }],
    } });
    expect(sessionTopicName({ platformId: 8, platformName: 'Book club' }, names)).toBe('Book club');
    expect(names).toEqual({ 2: 'Lifeline' });
  });
});
