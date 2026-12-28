import { describe, expect, it } from 'vitest';
import { keychainTarget, type MacItem } from '../../src/core/macKeychainTarget.js';

const item: MacItem = { service: 'example', account: 'fixture' };
const file = (name: string) => name === '/default' || name === '/custom';
function resolve(slot: MacItem, ...replies: (string | null)[]) {
  const plan = keychainTarget(slot, file);
  let step = plan.next();
  for (const reply of replies) {
    if (step.done) throw new Error('Unexpected early result');
    expect(step.value.includes('-w')).toBe(false);
    step = plan.next(reply);
  }
  if (!step.done) throw new Error('Unexpected extra query');
  return step.value;
}

describe('Mac item location', () => {
  it('keeps an existing item in its own keychain when the default changed', () => {
    const result = resolve(item, 'keychain: "/custom"\nattributes:');
    expect(result.file === '/custom' && result.exists).toBe(true);
  });
  it('uses the default only for confirmed absence', () => {
    const result = resolve(item, null, '"/default"');
    expect(result.file === '/default' && !result.exists).toBe(true);
    expect(() => resolve(item, '')).toThrow();
  });
  it('refuses an unavailable default or an unreadable location', () => {
    for (const answer of [null, '', '"/missing"', '"/default"\n"/custom"']) {
      expect(() => resolve(item, null, answer)).toThrow(/keychain/i);
    }
    expect(() => resolve(item, 'keychain: "/missing"')).toThrow(/keychain/i);
  });
  it('retains the legacy account selected by a service-only read', () => {
    const result = resolve({ ...item, legacy: true }, null,
      'keychain: "/custom"\n    "acct"<blob>="old"');
    expect(result.account === 'old' && result.file === '/custom').toBe(true);
  });
  it('requires a renewal to find the same item in the login keychain', () => {
    const login = { ...item, requiredFile: '/custom' };
    expect(() => resolve(login, null)).toThrow(/keychain/i);
    expect(() => resolve(login, 'keychain: "/default"')).toThrow(/keychain/i);
    expect(resolve(login, 'keychain: "/custom"').exists).toBe(true);
  });
});
