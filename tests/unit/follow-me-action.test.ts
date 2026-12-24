import { describe, it, expect } from 'vitest';
import { followMeActionRequest } from '../../src/core/followMeAction.js';

const ENROLL = '/subscription-pool/follow-me/enroll';

describe('follow-me-action: one of three steps with exactly its fields', () => {
  it.each([
    [{ action: 'start', mandateId: 'm1', accountId: 'a1', extra: 'x' }, `${ENROLL}/start`, { mandateId: 'm1', accountId: 'a1' }],
    [{ action: 'submit-code', id: 'a 1/2', code: 'c#1' }, `${ENROLL}/a%201%2F2/submit-code`, { code: 'c#1' }],
    [{ action: 'cancel', id: 'a1', code: 'ignored' }, `${ENROLL}/a1/cancel`, {}],
  ])('%o', (command, path, body) => {
    expect(followMeActionRequest(command)).toEqual({ path, body });
  });

  it.each([
    [null], [{}], [{ action: 'complete', id: 'a1' }],
    [{ action: 'start', mandateId: 'm1' }], [{ action: 'submit-code', id: 'a1', code: ' ' }],
    [{ action: 'submit-code', id: '', code: 'c' }], [{ action: 'cancel', id: 7 }],
    [{ action: 'cancel', id: '..' }], [{ action: 'cancel', id: '.' }], [{ action: 'cancel', id: 'a'.repeat(5000) }],
  ])('refuses %o', (command) => {
    expect(followMeActionRequest(command)).toBeNull();
  });
});
