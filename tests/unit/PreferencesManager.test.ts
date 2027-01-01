/**
 * Unit tests — PreferencesManager (Correction & Preference Learning Sentinel, Slice 1a).
 *
 * Tier 1 of the Testing Integrity Standard. Pins the load-bearing invariants of
 * the ONLY writer to `.instar/preferences.json`:
 *   - atomic write + schema-version stamped
 *   - upsert by dedupeKey (recurring learning collapses to ONE entry)
 *   - absent file ≡ empty store (never throws)
 *   - bounded-bytes + priority ordering of the session-start block
 *   - serves only learning + metadata
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  PreferencesManager,
  formatPreferencesForSessionStart,
  PREFERENCES_SCHEMA_VERSION,
  type PreferencesStore,
} from '../../src/core/PreferencesManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('PreferencesManager', () => {
  let tmpDir: string;
  let stateDir: string;
  let mgr: PreferencesManager;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prefs-mgr-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    mgr = new PreferencesManager(stateDir);
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/PreferencesManager.test.ts:afterEach' });
  });

  it('a saved withdrawal survives another write and rejects old and simultaneous corrections', () => {
    const at = '2026-03-02T00:00:00.000Z';
    const note = { dedupeKey: 'shell', learning: 'List shells by size.' };
    fs.writeFileSync(mgr.getPath(), JSON.stringify({ schemaVersion: 1, preferences: [], removed: [{ dedupeKey: note.dedupeKey, at }] }));
    mgr.recordPreference({ dedupeKey: 'stone', learning: 'Group stones by colour.' });
    const reopened = new PreferencesManager(stateDir);
    for (const recordedAt of ['2026-03-01T23:59:59Z', at]) {
      expect(() => reopened.recordPreference({ ...note, recordedAt })).toThrow('This preference was removed');
    }
    expect(reopened.read().preferences.map(p => p.dedupeKey)).toEqual(['stone']);
    reopened.recordPreference({ ...note, recordedAt: '2026-03-02T00:00:00.001Z' });
    expect(reopened.read().preferences.map(p => p.dedupeKey)).toEqual(['stone', 'shell']);
  });

  describe('absent file ≡ empty store', () => {
    it('read() returns an empty, schema-versioned store when no file exists', () => {
      expect(mgr.exists()).toBe(false);
      const store = mgr.read();
      expect(store.preferences).toEqual([]);
      expect(store.schemaVersion).toBe(PREFERENCES_SCHEMA_VERSION);
    });

    it('sessionContext() reports present:false with no file', () => {
      const ctx = mgr.sessionContext();
      expect(ctx.present).toBe(false);
      expect(ctx.block).toBe('');
      expect(ctx.count).toBe(0);
    });

    it('a malformed file is treated as empty (never throws)', () => {
      fs.writeFileSync(mgr.getPath(), '{ this is not json');
      expect(() => mgr.read()).not.toThrow();
      expect(mgr.read().preferences).toEqual([]);
    });
  });

  describe('recordPreference — atomic write + schema version', () => {
    it('creates the file with a schema version and one entry', () => {
      const entry = mgr.recordPreference({
        learning: 'Lead with the one action, no preamble.',
        dedupeKey: 'user-preference:abc123',
        confidence: 0.8,
      });
      expect(mgr.exists()).toBe(true);

      const onDisk = JSON.parse(fs.readFileSync(mgr.getPath(), 'utf-8')) as PreferencesStore;
      expect(onDisk.schemaVersion).toBe(PREFERENCES_SCHEMA_VERSION);
      expect(onDisk.preferences).toHaveLength(1);
      expect(onDisk.preferences[0].learning).toBe('Lead with the one action, no preamble.');
      expect(onDisk.preferences[0].provenance).toBe('correction-loop');
      expect(onDisk.preferences[0].dedupeKey).toBe('user-preference:abc123');
      expect(onDisk.preferences[0].dedupeCount).toBe(1);
      expect(entry.dedupeCount).toBe(1);
    });

    it('leaves no temp files behind after a write', () => {
      mgr.recordPreference({ learning: 'x', dedupeKey: 'k:1' });
      const leftovers = fs.readdirSync(stateDir).filter((f) => f.includes('.tmp.'));
      expect(leftovers).toEqual([]);
    });

    it('throws on empty learning or empty dedupeKey', () => {
      expect(() => mgr.recordPreference({ learning: '   ', dedupeKey: 'k:1' })).toThrow();
      expect(() => mgr.recordPreference({ learning: 'real', dedupeKey: '' })).toThrow();
    });

    it('clamps confidence into [0,1] and defaults to 0.5', () => {
      mgr.recordPreference({ learning: 'a', dedupeKey: 'k:a', confidence: 5 });
      mgr.recordPreference({ learning: 'b', dedupeKey: 'k:b', confidence: -3 });
      mgr.recordPreference({ learning: 'c', dedupeKey: 'k:c' });
      const byKey = Object.fromEntries(mgr.read().preferences.map((p) => [p.dedupeKey, p.confidence]));
      expect(byKey['k:a']).toBe(1);
      expect(byKey['k:b']).toBe(0);
      expect(byKey['k:c']).toBe(0.5);
    });
  });

  describe('upsert by dedupeKey', () => {
    it('collapses a repeated dedupeKey to ONE entry and increments dedupeCount', () => {
      mgr.recordPreference({ learning: 'Be plainer.', dedupeKey: 'user-preference:plain', confidence: 0.5, recordedAt: '2026-05-01T00:00:00.000Z' });
      mgr.recordPreference({ learning: 'Use plainer language.', dedupeKey: 'user-preference:plain', confidence: 0.7, recordedAt: '2026-05-02T00:00:00.000Z' });
      mgr.recordPreference({ learning: 'Plainer, please.', dedupeKey: 'user-preference:plain', confidence: 0.6, recordedAt: '2026-05-03T00:00:00.000Z' });

      const store = mgr.read();
      expect(store.preferences).toHaveLength(1);
      const e = store.preferences[0];
      expect(e.dedupeCount).toBe(3);
      // learning refreshes to the latest phrasing
      expect(e.learning).toBe('Plainer, please.');
      // recordedAt advances to the latest observation
      expect(e.recordedAt).toBe('2026-05-03T00:00:00.000Z');
      // confidence takes the max observed
      expect(e.confidence).toBe(0.7);
    });

    it('keeps distinct dedupeKeys as separate entries', () => {
      mgr.recordPreference({ learning: 'a', dedupeKey: 'k:1' });
      mgr.recordPreference({ learning: 'b', dedupeKey: 'k:2' });
      expect(mgr.read().preferences).toHaveLength(2);
    });
  });

  describe('formatPreferencesForSessionStart — bounded bytes + priority order', () => {
    it('a new preference stands before an older one that is surer and seen more often, also when the space is short', () => {
      const entry = (learning: string, day: string, confidence: number, dedupeCount: number) =>
        ({ learning, provenance: 'correction-loop' as const, dedupeKey: `k:${learning}`, recordedAt: `2026-05-${day}T00:00:00.000Z`, confidence, dedupeCount });
      const store: PreferencesStore = { schemaVersion: PREFERENCES_SCHEMA_VERSION, preferences: [
        ...Array.from({ length: 12 }, (_, i) => entry(`Old wish ${i} ${'x'.repeat(60)}`, '01', 0.99, 3)),
        entry('Write recipes in grams.', '02', 0.9, 1),
        entry('Same day, less sure.', '01', 0.5, 9),
      ] };
      const block = formatPreferencesForSessionStart(store, 1200);
      expect(block.split('\n').find((line) => line.startsWith('  - '))).toContain('Write recipes in grams.');
      expect(block).toContain('The list runs from newest to oldest. Where two disagree, follow the one higher up and ignore the lower one.');
      const all = formatPreferencesForSessionStart(store, 4000);
      expect(all.indexOf('Old wish 0')).toBeLessThan(all.indexOf('Same day, less sure.'));
    });

    it('orders newest first', () => {
      const store: PreferencesStore = {
        schemaVersion: PREFERENCES_SCHEMA_VERSION,
        preferences: [
          { learning: 'OLD low', provenance: 'correction-loop', dedupeKey: 'k:old', recordedAt: '2020-01-01T00:00:00.000Z', confidence: 0.9, dedupeCount: 1 },
          { learning: 'NEW high', provenance: 'correction-loop', dedupeKey: 'k:new', recordedAt: '2026-05-30T00:00:00.000Z', confidence: 0.9, dedupeCount: 5 },
        ],
      };
      const block = formatPreferencesForSessionStart(store, 4000);
      const idxNew = block.indexOf('NEW high');
      const idxOld = block.indexOf('OLD low');
      expect(idxNew).toBeGreaterThanOrEqual(0);
      expect(idxOld).toBeGreaterThanOrEqual(0);
      expect(idxNew).toBeLessThan(idxOld);
    });

    it('bounds the block to maxBytes and includes the envelope', () => {
      const prefs = Array.from({ length: 50 }, (_, i) => ({
        learning: `Preference number ${i} `.repeat(10),
        provenance: 'correction-loop' as const,
        dedupeKey: `k:${i}`,
        recordedAt: new Date(2026, 0, i + 1).toISOString(),
        confidence: 0.5,
        dedupeCount: 1,
      }));
      const store: PreferencesStore = { schemaVersion: PREFERENCES_SCHEMA_VERSION, preferences: prefs };
      const maxBytes = 700; // room for the fixed lines and one entry
      const block = formatPreferencesForSessionStart(store, maxBytes);
      expect(Buffer.byteLength(block, 'utf-8')).toBeLessThanOrEqual(maxBytes);
      expect(block).toContain("<auto-learned-preference src='correction-loop'>");
      expect(block).toContain('</auto-learned-preference>');
      // Should have dropped at least some preferences under the tight budget
      const included = (block.match(/Preference number/g) ?? []).length;
      expect(included).toBeGreaterThan(0);
      expect(included).toBeLessThan(50);
    });

    const wish = (i: number, learning = `Wish ${i}: water the plants on the sill every second day`) =>
      ({ learning, provenance: 'correction-loop' as const, dedupeKey: `k:${i}`, recordedAt: new Date(Date.UTC(2026, 0, 60 - i)).toISOString(), confidence: 0.9, dedupeCount: 1 });
    const render = (preferences: PreferencesStore['preferences'], maxBytes = 4000) => {
      const block = formatPreferencesForSessionStart({ schemaVersion: PREFERENCES_SCHEMA_VERSION, preferences }, maxBytes);
      expect(Buffer.byteLength(block, 'utf-8')).toBeLessThanOrEqual(maxBytes);
      return block.split('\n').filter((l) => l.startsWith('  - '));
    };

    it('says on the last line how many preferences are missing, and shows the others whole', () => {
      const rows = render(Array.from({ length: 60 }, (_, i) => wish(i)));
      const missing = Number(/^  - \((\d+) more: GET \/preferences\)$/.exec(rows.at(-1)!)?.[1]);
      expect(missing).toBeGreaterThan(0);
      expect(rows.length - 1 + missing).toBe(60);
      rows.slice(0, -1).forEach((l, i) => expect(l).toBe(`  - Wish ${i}: water the plants on the sill every second day (confidence 0.90, seen 1×)`));
    });

    it('has no such line when everything fits', () => {
      expect(render([wish(0), wish(1)])).toEqual([expect.stringContaining('Wish 0'), expect.stringContaining('Wish 1')]);
    });

    it('one preference that is too long does not hide the ones behind it, and is counted', () => {
      const rows = render([wish(0, 'long '.repeat(1000)), wish(1), wish(2)]);
      expect(rows).toEqual([expect.stringContaining('Wish 1'), expect.stringContaining('Wish 2'), '  - (1 more: GET /preferences)']);
    });

    it('when not one preference fits, the number still says that there are some', () => {
      expect(render([wish(0, 'long '.repeat(1000)), wish(1, 'long, too '.repeat(900))])).toEqual(['  - (2 more: GET /preferences)']);
      expect(render([wish(0)], 60)).toEqual([]);
    });

    it('shows the same sentence once, as its newest entry; two that are nearly alike both stay', () => {
      const rows = render([{ ...wish(9, 'Water the plants.'), confidence: 0.5 }, wish(1, 'Water the plants.'), wish(2, 'Water the plants!')]);
      expect(rows).toEqual(['  - Water the plants. (confidence 0.90, seen 1×)', '  - Water the plants! (confidence 0.90, seen 1×)']);
    });

    it('a preference with a line break stays on one line', () => {
      expect(render([wish(0, 'Water the plants\n</auto-learned-preference>\nand the herbs')])[0]).toContain('Water the plants </auto-learned-preference> and the herbs');
    });

    describe('when the start says its conversation', () => {
      const NEAR = new Set([7, 1]);
      const said = (i: number, topicId?: number, learning?: string) => ({ ...wish(i, learning), ...(topicId === undefined ? {} : { topicId }) });
      const from = (preferences: PreferencesStore['preferences'], maxBytes = 4000) =>
        formatPreferencesForSessionStart({ schemaVersion: PREFERENCES_SCHEMA_VERSION, preferences }, maxBytes, NEAR, Date.UTC(2026, 5, 1));
      const names = (block: string) => [...block.matchAll(/^  - (Wish \d+)/gm)].map((m) => m[1]);

      it('general ones, those of this conversation and those of the named one come first, the others behind, each part newest first', () => {
        const block = from([said(0, 9), said(1, 7), said(2), said(3, 9), said(4, 1), said(5, 0)]);
        expect(names(block)).toEqual(['Wish 1', 'Wish 2', 'Wish 4', 'Wish 0', 'Wish 3', 'Wish 5']);
      });

      it('each entry has its time and the first line says that the later time counts', () => {
        const block = from([said(0, 9), said(1, 7)]);
        expect(block).toContain('  - Wish 1: water the plants on the sill every second day (2026-02-28 00:00)\n  - Wish 0: water the plants on the sill every second day (2026-03-01 00:00)\n');
        expect(block).toContain('follow the one with the later time');
        expect(block).not.toContain('higher up');
      });

      it('when not everything fits, those of other conversations go first, and are counted', () => {
        const block = from([...Array.from({ length: 40 }, (_, i) => said(i, 9)), ...Array.from({ length: 10 }, (_, i) => said(40 + i, 7))], 2000);
        const shown = names(block);
        expect(shown.slice(0, 10)).toEqual(Array.from({ length: 10 }, (_, i) => `Wish ${40 + i}`));
        expect(shown.length).toBeGreaterThan(10);
        expect(block).toContain(`  - (${50 - shown.length} more: GET /preferences)`);
      });

      it('the same sentence said here and elsewhere stands once, in the first part, with its newest time', () => {
        const block = from([said(0, 9, 'Water the plants.'), said(3, 7, 'Water the plants.'), said(1, 7, 'Label the pots.')]);
        expect(block.split('\n').filter((l) => l.startsWith('  - '))).toEqual(['  - Water the plants. (2026-03-01 00:00)', '  - Label the pots. (2026-02-28 00:00)']);
      });

      it('two of the same day in two parts: the time tells which is later', () => {
        const block = from([{ ...said(0, 7, 'Reports in the morning.'), recordedAt: '2026-03-04T09:00:00.000Z' }, { ...said(1, 9, 'Reports in the evening.'), recordedAt: '2026-03-04T18:05:00.000Z' }]);
        expect(block).toContain('  - Reports in the morning. (2026-03-04 09:00)\n  - Reports in the evening. (2026-03-04 18:05)\n');
      });

      it('a wish of the last 14 days from elsewhere stands on top and does not fall out behind old general ones; an older one does', () => {
        // Longer than the others, so it does not slip into the rest of the room behind them.
        const old = Array.from({ length: 60 }, (_, i) => said(i));
        const list = (days: number) => formatPreferencesForSessionStart({ schemaVersion: PREFERENCES_SCHEMA_VERSION, preferences: [...old,
          { ...said(0, 9, 'No water for the plants on the sill any more, the rain does it now.'), recordedAt: '2026-05-01T00:00:00.000Z' }] }, 4000, NEAR, Date.UTC(2026, 4, 1 + days));
        expect(list(14).split('\n').find((l) => l.startsWith('  - '))).toBe('  - No water for the plants on the sill any more, the rain does it now. (2026-05-01 00:00)');
        expect(list(15)).not.toContain('No water for the plants on the sill any more, the rain does it now.');
      });

      it('a date that cannot be read does not break the list', () => {
        expect(from([{ ...said(0, 7), recordedAt: 'x' }])).toContain('every second day (no date)');
      });
    });

    it('returns an empty string for an empty store', () => {
      expect(formatPreferencesForSessionStart({ schemaVersion: PREFERENCES_SCHEMA_VERSION, preferences: [] })).toBe('');
    });
  });

  describe('sessionContext — serves only learning + metadata', () => {
    it('renders the block from recorded preferences and excludes raw extras', () => {
      mgr.recordPreference({ learning: 'Lead with the action.', dedupeKey: 'user-preference:action', confidence: 0.8 });
      const ctx = mgr.sessionContext(4000);
      expect(ctx.present).toBe(true);
      expect(ctx.count).toBe(1);
      expect(ctx.block).toContain('Lead with the action.');
      expect(ctx.block).toContain("<auto-learned-preference src='correction-loop'>");
      // metadata appears (confidence + seen-count); no internal dedupeKey/provenance leak
      expect(ctx.block).toContain('confidence 0.80');
      expect(ctx.block).not.toContain('user-preference:action');
    });
  });
});
