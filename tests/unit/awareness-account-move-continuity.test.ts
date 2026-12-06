// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Account-move continuity awareness entry
 * (src/data/awareness/account-move-continuity.md): the registry reader accepts
 * it, and the rendered Feature notes text names the read route with the
 * agent's own port.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createRegistry, defaultRegistry } from '../../src/awareness/registry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ENTRY = path.join(ROOT, 'src/data/awareness/account-move-continuity.md');
const ID = 'account-move-continuity';

let tmp: string;
beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'awareness-move-continuity-')); });
afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/awareness-account-move-continuity.test.ts' });
});

describe('awareness entry: account-move-continuity', () => {
  it('is accepted by the registry reader on its own (no error rows)', () => {
    fs.copyFileSync(ENTRY, path.join(tmp, `${ID}.md`));
    const r = createRegistry(pathToFileURL(tmp + path.sep));
    expect(r.errors()).toEqual([]);
    const entries = r.eligibleEntries({ port: 4042, hasTelegram: false });
    expect(entries.map(e => e.id)).toEqual([ID]);
    expect(entries[0].title).toBe('Account moves keep the conversation or say they did not');
    expect(entries[0].requires).toBeNull();
  });

  it('is in the package registry and has no error row there', () => {
    const r = defaultRegistry();
    expect(r.errors().filter(e => e.id === ID || e.id === `${ID}.md`)).toEqual([]);
    expect(r.eligibleEntries({ port: 4042, hasTelegram: false }).map(e => e.id)).toContain(ID);
    expect(r.eligibleEntries({ port: 4042, hasTelegram: true }).map(e => e.id)).toContain(ID);
  });

  it('its rendered text names GET /subscription-pool/swap-continuity on the agent port', () => {
    fs.copyFileSync(ENTRY, path.join(tmp, `${ID}.md`));
    const r = createRegistry(pathToFileURL(tmp + path.sep));
    const text = r.renderSection({ port: 5151, hasTelegram: false });
    expect(text).toContain('/subscription-pool/swap-continuity');
    expect(text).toContain('http://localhost:5151/subscription-pool/swap-continuity');
    expect(text).not.toContain('{{port}}');
    expect(text).toContain('**Account moves keep the conversation or say they did not** — ');
    // Only `resumed` counts as kept; every reported state is named.
    for (const state of ['`pending`', '`resumed`', '`fresh`', '`unknown`', '`unconfirmed`']) expect(text).toContain(state);
    expect(text).toContain('never say it was preserved unless the move reports `resumed`');
  });
});
