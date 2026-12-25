/**
 * Another program (the inbox drainer) appends to the same feedback file at any time. The store must never
 * move its cursor past a row it has not read: such a report stays unseen until the next full load.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const hook = vi.hoisted(() => ({ afterRead: null as null | (() => void) }));
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return {
    ...actual,
    readFileSync: ((...args: Parameters<typeof actual.readFileSync>) => {
      const out = actual.readFileSync(...args);
      const act = String(args[0]).endsWith('feedback.jsonl') ? hook.afterRead : null;
      if (act) { hook.afterRead = null; act(); }
      return out;
    }) as typeof actual.readFileSync,
  };
});

import { FeedbackSourceGenerations } from '../../../src/feedback-factory/store/FeedbackSourceGenerations.js';
import { JsonlFeedbackStore } from '../../../src/feedback-factory/store/JsonlFeedbackStore.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

const report = (feedbackId: string) => ({ feedbackId, status: 'unprocessed', title: `Crash on boot ${feedbackId}`, description: 'x', type: 'bug' });

describe('JsonlFeedbackStore: a row from another program', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-foreign-row-'));
    fs.writeFileSync(path.join(dir, 'feedback.jsonl'), `${JSON.stringify(report('own'))}\n`);
  });
  afterEach(() => {
    hook.afterRead = null;
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'feedback-store-foreign-row.test.ts' });
  });

  it('is still read when it arrives right after the store wrote its own row', () => {
    const store = new JsonlFeedbackStore(dir);
    const source = (store as unknown as { sourceGenerations: FeedbackSourceGenerations }).sourceGenerations;
    const append = source.append.bind(source);
    const other = new FeedbackSourceGenerations(dir);
    vi.spyOn(source, 'append').mockImplementationOnce((row) => {
      const own = append(row);
      other.append(report('foreign'));
      return own;
    });
    store.addFeedback(report('second'));
    expect(store.syncExternalAppends()).toEqual({ projected: 1, lagBytes: 0 });
    expect(store.stats().total).toBe(3);
  });

  it('is still read when it arrives while the store loads the file', () => {
    hook.afterRead = () => new FeedbackSourceGenerations(dir).append(report('foreign'));
    const store = new JsonlFeedbackStore(dir);
    expect(store.stats().total).toBe(1);
    expect(store.syncExternalAppends()).toEqual({ projected: 1, lagBytes: 0 });
    expect(store.stats().total).toBe(2);
  });
});
