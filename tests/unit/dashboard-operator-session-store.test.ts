import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PhoneDesktopSessionStore } from '../../src/server/PhoneDesktopSessionStore.js';
import { describe, expect, it } from 'vitest';
import { DashboardOperatorSessionStore } from '../../src/server/DashboardOperatorSessionStore.js';

describe('DashboardOperatorSessionStore', () => {
  it('issues opaque, bounded, non-sliding operator proofs', () => {
    let now = 1_000_000;
    const store = new DashboardOperatorSessionStore({ now: () => now, ttlMs: 60_000, maxSessions: 2 });
    const first = store.issue();
    expect(first.token).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(store.verify(first.token)).toBe(true);
    expect(store.verify('ordinary-api-bearer')).toBe(false);
    now += 60_000;
    expect(store.verify(first.token)).toBe(false);
  });

  it('evicts the oldest proof at its hard capacity', () => {
    const store = new DashboardOperatorSessionStore({ ttlMs: 60_000, maxSessions: 2 });
    const first = store.issue().token;
    const second = store.issue().token;
    const third = store.issue().token;
    expect(store.verify(first)).toBe(false);
    expect(store.verify(second)).toBe(true);
    expect(store.verify(third)).toBe(true);
  });
});

describe('short unlocks on this computer', () => {
  function fixture() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'local-unlocks-'));
    const time = { now: 10_000_000, mark: 'test-mark' as string | null };
    const at = () => time.now;
    const file = (machine = 'fixture') => ({ stateDir: dir, machine, pinMark: () => time.mark });
    const pin = (machine?: string) => new DashboardOperatorSessionStore({ now: at, maxSessions: 2, persistence: file(machine) });
    const phone = () => new PhoneDesktopSessionStore(at, 900_000, 32, 0, file());
    return { dir, time, pin, phone, root: path.join(dir, 'state', 'machine-local', 'unlock-proofs'),
      clean: () => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/dashboard-operator-session-store.test.ts' }) };
  }

  it('keeps the original final minute, excludes secrets and drops superseded proofs across restarts', async () => {
    const f = fixture();
    try {
      const pin = f.pin(), phone = f.phone();
      const first = pin.issue(), second = pin.issue(), last = pin.issue();
      const signIn = 'invented-sign-in';
      const a = phone.issue('a', signIn), b = phone.issue('a', signIn), c = phone.issue('a', signIn);
      for (const name of ['dashboard-operator.json', 'everyday-phone.json']) {
        const file = path.join(f.root, name);
        expect(fs.existsSync(file)).toBe(true);
        const data = fs.readFileSync(file, 'utf8');
        expect(fs.statSync(file).mode & 0o777).toBe(0o600);
        for (const raw of [second.token, last.token, b.token, c.token, signIn, 'test-mark']) expect(data).not.toContain(raw);
      }
      f.time.now += 840_000;
      const p = f.pin(), q = f.phone();
      expect([first, second, last].map(x => p.verify(x.token))).toEqual([false, true, true]);
      expect([a, b, c].map(x => q.verify(x.token, () => true, signIn))).toEqual([null, 'a', 'a']);
      expect(q.verify(c.token, () => true, 'other')).toBeNull();
      expect(f.phone().verify(c.token, () => false, signIn)).toBeNull();
      expect(f.phone().verify(c.token, () => true, signIn)).toBeNull();
      f.time.now += 60_000;
      expect(p.verify(last.token)).toBe(false);
      expect(q.verify(b.token, () => true, signIn)).toBeNull();
      expect(f.pin().verify(last.token)).toBe(false);
    } finally { f.clean(); }
  });

  it('never signs older live approvals with a new generation', () => {
    const f = fixture();
    try {
      const pin = f.pin(), phone = f.phone();
      const old = pin.issue(), oldPhone = phone.issue('fixture', 'signin');
      f.time.mark = 'next';
      expect(pin.verify(old.token)).toBe(false);
      expect(phone.verify(oldPhone.token, () => true, 'signin')).toBeNull();
      const p = pin.issue(), q = phone.issue('fixture', 'signin');
      f.time.mark = 'third';
      const live = pin.issue(), livePhone = phone.issue('fixture', 'signin');
      const restored = f.pin(), restoredPhone = f.phone();
      expect(restored.verify(p.token)).toBe(false);
      expect(restoredPhone.verify(q.token, () => true, 'signin')).toBeNull();
      expect(restored.verify(live.token)).toBe(true);
      expect(restoredPhone.verify(livePhone.token, () => true, 'signin')).toBe('fixture');
    } finally { f.clean(); }
  });

  it('rejects a changed or unreadable PIN mark, a different machine, a backward clock and a changed deadline', async () => {
    const f = fixture();
    try {
      const first = f.pin().issue();
      f.time.mark = 'changed';
      expect(f.pin().verify(first.token)).toBe(false);
      const second = f.pin().issue();
      f.time.mark = null;
      expect(f.pin().verify(second.token)).toBe(false);
      f.time.mark = 'fresh';
      const foreign = f.pin().issue();
      expect(f.pin('other').verify(foreign.token)).toBe(false);
      const reversed = f.pin().issue();
      f.time.now -= 3_600_000;
      expect(f.pin().verify(reversed.token)).toBe(false);
      f.time.now += 3_600_000;
      expect(f.pin().verify(reversed.token)).toBe(false);
      const changed = f.pin().issue();
      const file = path.join(f.root, 'dashboard-operator.json');
      const record = JSON.parse(fs.readFileSync(file, 'utf8'));
      record.rows[0].expiresAtMs -= 1;
      fs.writeFileSync(file, JSON.stringify(record));
      expect(f.pin().verify(changed.token)).toBe(false);
      const pin = f.pin(), phone = f.phone();
      const p = pin.issue(), q = phone.issue('device', 'test');
      pin.clear(); phone.clear();
      expect(f.pin().verify(p.token)).toBe(false);
      expect(f.phone().deviceOf(q.token)).toBeNull();
    } finally { f.clean(); }
  });

  it('keeps ordinary unlocks usable in memory when a snapshot is corrupt or cannot be written', async () => {
    const f = fixture();
    try {
      fs.mkdirSync(f.root, { recursive: true });
      fs.writeFileSync(path.join(f.root, 'dashboard-operator.json'), '{', { mode: 0o600 });
      const pin = f.pin();
      expect(pin.verify(pin.issue().token)).toBe(true);
      fs.mkdirSync(path.join(f.root, 'everyday-phone.json'));
      const phone = f.phone();
      const issued = phone.issue('fixture', 'example');
      expect(phone.verify(issued.token, () => true, 'example')).toBe('fixture');
      expect(f.phone().size()).toBe(0);
      const good = f.pin().issue();
      expect(f.pin().verify(good.token)).toBe(true);
      expect(new PhoneDesktopSessionStore().deviceOf(issued.token)).toBeNull();
    } finally { f.clean(); }
  });
});
