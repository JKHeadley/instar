import { describe, expect, it } from 'vitest';
import { restartRefusalText } from '../../src/core/restartRefusalText.js';
import type { RefreshFailureCode } from '../../src/core/SessionRefresh.js';

const codes: RefreshFailureCode[] = [
  'topic_elsewhere', 'rate_limited', 'session_not_found', 'not_telegram_bound', 'no_telegram_adapter',
  'slack_respawner_unwired', 'refresh_in_progress', 'session-busy', 'refresh_intent_changed',
  'conversation-not-carried', 'superseded',
];

describe('what /restart says when nothing was restarted', () => {
  it('says nothing special after a real restart', () => {
    expect(restartRefusalText({ ok: true, newSessionName: 'demo', topicId: 42 })).toBeNull();
  });

  it.each(codes)('%s: says it was not restarted, without internal words', (code) => {
    const text = restartRefusalText({ ok: false, code, message: 'INTERNAL demo-session' });
    expect(text).toMatch(/not restarted/i);
    expect(text).not.toContain('INTERNAL');
    expect(text).not.toContain(code);
  });

  it('asks for a second try while the server is still starting', () => {
    expect(restartRefusalText(undefined)).toMatch(/^Not restarted: .*try \/restart again/);
  });
});
