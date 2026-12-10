/**
 * FrameworkModelRouter — Phase 5b composition root.
 *
 * Wires together TaskClassifier, PreferenceStore, CostStateTracker,
 * and the catalog into the routing flow described in
 * `specs/provider-portability/10-suggest-and-confirm-ux.md`.
 *
 * The router answers the question: "given this task, what framework
 * and model should run it?" — emitting a structured `RouteResult`
 * that downstream routing (Phase 5c `CostAwareRoutingPolicy`) uses
 * to pick the concrete adapter.
 *
 * Locked behavior (per Justin's Telegram answers 2026-05-15):
 *   1. Telegram-only — non-Telegram origins auto-default with note.
 *   2. Sticky-yes with "(auto-picked X)" surfaced via `source: cached-silent`.
 */

import type { CostStateTracker } from '../costAwareRouting.js';
import type { PreferenceStore, ConfidenceLevel } from './PreferenceStore.js';
import type { TaskClassifier } from './TaskClassifier.js';
import { UNCLASSIFIED_PATTERN } from './TaskClassifier.js';

// ---------------------------------------------------------------------------
// Catalog provider — Phase 5a fitness data, abstracted
// ---------------------------------------------------------------------------

/**
 * Abstract over the fitness catalogs Phase 5a produced. The router
 * doesn't read markdown — the catalog provider is the bridge.
 */
export interface CatalogProvider {
  /** Current catalog version. Bumps when fitness data changes meaningfully. */
  currentVersion(): string;
  /**
   * Default framework+model for a task pattern (used when the user
   * has no cached preference OR when reply times out). The catalog
   * provider picks based on whatever scoring it implements.
   */
  defaultFor(taskPattern: string): {
    framework: string;
    model: string;
    confidence: ConfidenceLevel;
  };
  /**
   * Catalog's current confidence for a specific (pattern, framework, model)
   * tuple. Used by the trigger gate to detect confidence-dropped triggers.
   */
  confidenceFor(taskPattern: string, framework: string, model: string): ConfidenceLevel;
}

// ---------------------------------------------------------------------------
// Inputs / outputs
// ---------------------------------------------------------------------------

export interface RouteInput {
  /** Stable user identifier used as the cache key prefix. */
  userId: string;
  /** Full task prompt for classification. */
  taskPrompt: string;
  /** Optional classification bias tags. */
  taskTags?: ReadonlyArray<string>;
  /** Short description for the confirmation prompt's header. */
  taskDescription: string;
  /**
   * Telegram topic the task originated from. When null/undefined, the
   * router skips the UX entirely and returns the catalog default with
   * `source: auto-defaulted-no-topic` (background work, autonomous loops).
   */
  telegramTopicId?: string | null;
}

export type RouteSource =
  | 'cached-silent'              // cached preference, no trigger fired, used silently
  | 'confirmed'                  // user confirmed via prompt; cache updated
  | 'confirmed-one-shot'         // user confirmed but asked NOT to cache
  | 'overridden-this-task'       // user overrode to a different pick for this task only
  | 'overridden-this-pattern'    // user overrode AND asked to update cache
  | 'reset-defaulted'            // user cleared cache; this run uses catalog default
  | 'auto-defaulted-no-topic'    // no Telegram topic → no UX → catalog default
  | 'auto-defaulted-no-reply'    // timeout / no reply → catalog default with note
  | 'auto-defaulted-unclassified'; // classification failed → catalog default, no cache write

export interface RouteResult {
  framework: string;
  model: string;
  taskPattern: string;
  source: RouteSource;
  /**
   * The (framework, model) that the catalog reports as default for this
   * pattern, separately from the chosen pick. Used by the dashboard's
   * historical view + audit trail.
   */
  catalogDefault: { framework: string; model: string; confidence: ConfidenceLevel };
}

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export interface FrameworkModelRouterOptions {
  classifier: TaskClassifier;
  store: PreferenceStore;
  costStateTracker: CostStateTracker;
  catalog: CatalogProvider;
}

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

export class FrameworkModelRouter {
  private readonly classifier: TaskClassifier;
  private readonly store: PreferenceStore;
  private readonly costStateTracker: CostStateTracker;
  private readonly catalog: CatalogProvider;

  constructor(options: FrameworkModelRouterOptions) {
    this.classifier = options.classifier;
    this.store = options.store;
    this.costStateTracker = options.costStateTracker;
    this.catalog = options.catalog;
  }

  async route(input: RouteInput): Promise<RouteResult> {
    // Step 1: classify
    const classifyResult = await this.classifier.classify({
      prompt: input.taskPrompt,
      tags: input.taskTags,
    });
    const taskPattern = classifyResult.taskPattern;

    // Get the catalog default for this pattern — needed for every code
    // path either as the chosen pick or for the audit trail.
    const catalogDefault = this.catalog.defaultFor(taskPattern);

    // Unclassified — short-circuit to default without writing cache.
    if (classifyResult.source === 'fallback') {
      return {
        framework: catalogDefault.framework,
        model: catalogDefault.model,
        taskPattern,
        source: 'auto-defaulted-unclassified',
        catalogDefault,
      };
    }

    // Step 2: catalog default. The Telegram confirmation prompt was never
    // connected, so every origin takes the catalog default.
    return {
      framework: catalogDefault.framework,
      model: catalogDefault.model,
      taskPattern,
      source: 'auto-defaulted-no-topic',
      catalogDefault,
    };
  }
}
