/**
 * Unit tests for FrameworkModelRouter (Phase 5b.4 — composition root).
 *
 * Verifies the remaining flow paths: no-topic and unclassified. Uses real
 * (in-memory) PreferenceStore + CostStateTracker; stubs for TaskClassifier
 * and CatalogProvider so each path is deterministic.
 */

import { describe, it, expect } from 'vitest';
import {
  FrameworkModelRouter,
  type CatalogProvider,
  type RouteInput,
} from '../../../../src/providers/uxConfirm/FrameworkModelRouter.js';
import {
  PreferenceStore,
} from '../../../../src/providers/uxConfirm/PreferenceStore.js';
import { CostStateTracker } from '../../../../src/providers/costAwareRouting.js';
import { TaskClassifier, UNCLASSIFIED_PATTERN } from '../../../../src/providers/uxConfirm/TaskClassifier.js';
import type { IntelligenceProvider } from '../../../../src/core/types.js';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const PATTERN = 'code-refactor-typescript';
const USER = 'justin';
const TOPIC = '9984';

function makeCatalog(): CatalogProvider {
  return {
    currentVersion: () => 'v0.1',
    defaultFor: () => ({
      framework: 'claude-code',
      model: 'opus-4.7',
      confidence: 'HIGH',
    }),
    confidenceFor: () => 'HIGH',
  };
}

function makeClassifier(slug: string): TaskClassifier {
  return new TaskClassifier({
    intelligence: { evaluate: async () => slug },
  });
}

function makeRouter(opts: {
  classifierSlug?: string;
  classifierFailure?: boolean;
  catalog?: CatalogProvider;
  store?: PreferenceStore;
}): { router: FrameworkModelRouter; store: PreferenceStore } {
  const store = opts.store ?? new PreferenceStore({ dbPath: ':memory:' });
  const classifier = opts.classifierFailure
    ? new TaskClassifier({
        intelligence: {
          evaluate: async () => {
            throw new Error('upstream down');
          },
        },
      })
    : makeClassifier(opts.classifierSlug ?? PATTERN);
  const costStateTracker = new CostStateTracker({
    readSdkCredit: async () => null,
  });
  const catalog = opts.catalog ?? makeCatalog();
  return {
    router: new FrameworkModelRouter({ classifier, store, costStateTracker, catalog }),
    store,
  };
}

const INPUT: RouteInput = {
  userId: USER,
  taskPrompt: 'refactor the imessage adapter to use the new transport',
  taskDescription: 'refactor imessage adapter',
  telegramTopicId: TOPIC,
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('FrameworkModelRouter — auto-default paths', () => {
  it('returns catalog default with source=auto-defaulted-no-topic when telegramTopicId is null', async () => {
    const { router } = makeRouter({});
    const result = await router.route({ ...INPUT, telegramTopicId: null });
    expect(result.source).toBe('auto-defaulted-no-topic');
    expect(result.framework).toBe('claude-code');
    expect(result.model).toBe('opus-4.7');
  });

  it('returns catalog default with source=auto-defaulted-no-topic when telegramTopicId is undefined', async () => {
    const { router } = makeRouter({});
    const result = await router.route({
      userId: USER,
      taskPrompt: 'whatever',
      taskDescription: 'whatever',
    });
    expect(result.source).toBe('auto-defaulted-no-topic');
  });

  it('returns auto-defaulted-unclassified when the classifier throws / fails', async () => {
    const { router, store } = makeRouter({ classifierFailure: true });
    const result = await router.route(INPUT);
    expect(result.source).toBe('auto-defaulted-unclassified');
    expect(result.taskPattern).toBe(UNCLASSIFIED_PATTERN);
    // Cache should NOT be written for an unclassified pattern.
    expect(store.get(USER, UNCLASSIFIED_PATTERN)).toBeNull();
  });
});
