/**
 * Round 11 (docs/specs/pr-description-route.md, caller binding): a re-invocation or a pushed readback result is bound to
 * the server-issued session id captured at proposal, never to the caller-supplied session name.
 */
import { describe, expect, it } from 'vitest';
import { bindCaller, resolveBoundCaller } from '../../src/core/trustJourney/prDescriptionCallerBinding.js';

const running = [
  { id: 'sess-asker-0001', tmuxSession: 'test-asker' },
  { id: 'sess-victim-0002', tmuxSession: 'test-victim' },
];

describe('bindCaller: captured at proposal', () => {
  it('binds the caller whose server-issued id runs here under the name it sent', () => {
    expect(bindCaller('sess-asker-0001', 'test-asker', running)).toBe('sid:sess-asker-0001');
  });

  it('round 14: the session name is required: an id with no name, or an empty name, binds nothing', () => {
    expect(bindCaller('sess-asker-0001', undefined, running)).toBeUndefined();
    expect(bindCaller('sess-asker-0001', '', running)).toBeUndefined();
    expect(bindCaller('sess-asker-0001', 42, running)).toBeUndefined();
  });

  it('a spoofed name binds nothing: another session\'s name with my id, or a name with no id at all', () => {
    // The asker claims to be the victim: its own id does not run under that name.
    expect(bindCaller('sess-asker-0001', 'test-victim', running)).toBeUndefined();
    // A name alone (the old X-Session-Name hint) proves nothing.
    expect(bindCaller(undefined, 'test-victim', running)).toBeUndefined();
    expect(bindCaller('', 'test-victim', running)).toBeUndefined();
    // An id that is not running here, or is not an id at all.
    expect(bindCaller('sess-gone-0003', 'test-victim', running)).toBeUndefined();
    expect(bindCaller('../x', 'test-asker', running)).toBeUndefined();
  });
});

describe('resolveBoundCaller: delivered only on a match', () => {
  it('sends to the running session with exactly that id', () => {
    expect(resolveBoundCaller('sid:sess-asker-0001', running)).toBe('test-asker');
  });

  it('a plain name (a spoofed or pre-round-11 value) or an id no longer running delivers nothing', () => {
    expect(resolveBoundCaller('test-victim', running)).toBeNull();
    expect(resolveBoundCaller('sid:sess-gone-0003', running)).toBeNull();
    // The id now runs under another name (a replaced session): it still reaches only that exact id.
    expect(resolveBoundCaller('sid:sess-asker-0001', [{ id: 'sess-asker-0001', tmuxSession: 'renamed' }])).toBe('renamed');
    expect(resolveBoundCaller('sid:sess-asker-0001', [{ id: 'other', tmuxSession: 'test-asker' }])).toBeNull();
  });
});
