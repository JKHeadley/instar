/**
 * MemoryExporter — Generates MEMORY.md from SemanticMemory entities.
 *
 * Phase 6 of the memory architecture (PROP-memory-architecture.md).
 * The inverse of MemoryMigrator: reads the knowledge graph and renders
 * a well-structured markdown file suitable for session injection.
 *
 * After Phase 6, MEMORY.md transitions from "source of truth" to
 * "generated snapshot" — a human-readable export of what the agent knows,
 * regenerated periodically from the canonical SemanticMemory store.
 *
 * Design decisions:
 *   - Groups entities by domain first, then by type within each domain
 *   - Filters by minimum confidence (stale entities excluded)
 *   - Sorts by confidence descending within each group
 *   - Includes metadata footer (generation timestamp, entity count, coverage)
 *   - Backward compatible: generated MEMORY.md has the same structure agents expect
 *   - Entities without a domain go under "General Knowledge"
 */

import fs from 'node:fs';
import path from 'node:path';
import type { SemanticMemory } from './SemanticMemory.js';
import type { MemoryEntity, EntityType } from '../core/types.js';

// ─── Types ──────────────────────────────────────────────────────

export interface MemoryExporterConfig {
  /** SemanticMemory instance to read from */
  semanticMemory: SemanticMemory;
  /** Minimum confidence to include in export (default: 0.2) */
  minConfidence?: number;
  /** Maximum entities to include (default: 200) */
  maxEntities?: number;
  /** Agent name for the header (default: 'Agent') */
  agentName?: string;
  /** Whether to include metadata footer (default: true) */
  includeFooter?: boolean;
  /**
   * Include entities written by the session activity digest (source
   * `session:<id>`). Default false. Those are per-session status snapshots
   * (queue positions, PR states) stored at a flat 0.7 confidence; with every
   * entity tied, newest-first let one day's churn fill all 200 slots of the
   * file every session loads. They stay in SemanticMemory and searchable;
   * they just stop riding every session start.
   */
  includeSessionDigests?: boolean;
}

export interface ExportResult {
  /** The generated markdown content */
  markdown: string;
  /** Number of entities included */
  entityCount: number;
  /** Number of entities excluded (below confidence threshold) */
  excludedCount: number;
  /** Number of domain groups */
  domainCount: number;
  /** Estimated tokens in the output */
  estimatedTokens: number;
}

export interface WriteResult extends ExportResult {
  /** Path the file was written to */
  filePath: string;
  /** File size in bytes */
  fileSizeBytes: number;
}

// ─── Constants ─────────────────────────────────────────────────

/** Human-readable labels for entity types */
const TYPE_LABELS: Record<EntityType, string> = {
  fact: 'Facts',
  person: 'People',
  project: 'Projects',
  tool: 'Tools',
  pattern: 'Patterns',
  decision: 'Decisions',
  lesson: 'Lessons',
};

/** Display order for entity types within a domain section */
const TYPE_ORDER: EntityType[] = [
  'project', 'person', 'tool', 'fact', 'pattern', 'decision', 'lesson',
];

/** Human-readable labels for domains */
const DOMAIN_LABELS: Record<string, string> = {
  infrastructure: 'Infrastructure',
  development: 'Development',
  relationships: 'Relationships',
  business: 'Business',
  frontend: 'Frontend',
  backend: 'Backend',
  security: 'Security',
  communication: 'Communication',
};

/** Display order for domains */
const DOMAIN_ORDER = [
  'infrastructure', 'development', 'backend', 'frontend',
  'security', 'business', 'relationships', 'communication',
];

/** The footer line that ends the generated part of the file. */
const GENERATED_FOOTER = /^\*Auto-generated from SemanticMemory \(.*\*$/gm;

/**
 * The part of an existing MEMORY.md this exporter did not write: everything below
 * the last generated footer, or the whole file when it has none (hand-written).
 * Pre-compaction pointer lines are left out: each points to its own file in
 * `.instar/memory/`, and hundreds arrive a day, so keeping them would grow the
 * file without limit.
 */
function notesToKeep(existing: string): string {
  const footer = [...existing.matchAll(GENERATED_FOOTER)].at(-1);
  const below = footer ? existing.slice(footer.index + footer[0].length) : existing;
  return below
    .split('\n')
    .filter(line => !line.startsWith('- [precompact: ') && line.trimEnd() !== '## Pre-Compaction Saves')
    .join('\n')
    .trim();
}

// ─── Implementation ─────────────────────────────────────────────

export class MemoryExporter {
  private readonly memory: SemanticMemory;
  private readonly minConfidence: number;
  private readonly maxEntities: number;
  private readonly agentName: string;
  private readonly includeFooter: boolean;
  private readonly includeSessionDigests: boolean;

  constructor(config: MemoryExporterConfig) {
    this.memory = config.semanticMemory;
    this.minConfidence = config.minConfidence ?? 0.2;
    this.maxEntities = config.maxEntities ?? 200;
    this.agentName = config.agentName ?? 'Agent';
    this.includeFooter = config.includeFooter ?? true;
    this.includeSessionDigests = config.includeSessionDigests ?? false;
  }

  /**
   * Generate MEMORY.md content from SemanticMemory.
   * Returns the markdown string and metadata about what was included.
   */
  generate(): ExportResult {
    const allData = this.memory.export();

    // Filter by confidence and expiry
    const now = Date.now();
    const eligible = allData.entities.filter(e => {
      if (e.confidence < this.minConfidence) return false;
      if (e.expiresAt && new Date(e.expiresAt).getTime() < now) return false;
      // Session-digest snapshots go stale within hours (see includeSessionDigests).
      if (!this.includeSessionDigests && typeof e.source === 'string' && e.source.startsWith('session:')) return false;
      return true;
    });

    // A replaced entity stays out while its replacement is itself eligible. Two
    // entities that replace each other both stay.
    const eligibleIds = new Set(eligible.map(e => e.id));
    const links = allData.edges.filter(e => e.relation === 'supersedes' && eligibleIds.has(e.fromId));
    const pairs = new Set(links.map(e => `${e.fromId}>${e.toId}`));
    const replaced = new Set(links.filter(e => !pairs.has(`${e.toId}>${e.fromId}`)).map(e => e.toId));
    const current = eligible.filter(e => !replaced.has(e.id));

    // Sort by confidence descending, then by lastVerified descending
    current.sort((a, b) => {
      const confDiff = b.confidence - a.confidence;
      if (Math.abs(confDiff) > 0.01) return confDiff;
      return new Date(b.lastVerified).getTime() - new Date(a.lastVerified).getTime();
    });

    // Cap at maxEntities
    const included = current.slice(0, this.maxEntities);
    const excludedCount = allData.entities.length - included.length;

    // Group by domain, then by type within each domain
    const grouped = this.groupEntities(included);

    // Render to markdown
    const markdown = this.renderMarkdown(grouped);

    const estimatedTokens = Math.ceil(markdown.length / 4);

    return {
      markdown,
      entityCount: included.length,
      excludedCount,
      domainCount: Object.keys(grouped).length,
      estimatedTokens,
    };
  }

  /**
   * Generate and write MEMORY.md to a file path. Notes added below the generated
   * part (jobs and sessions append there) are kept. Without the footer the two
   * parts cannot be told apart, so `includeFooter: false` still replaces the file.
   */
  write(filePath: string): WriteResult {
    const result = this.generate();

    // Guard: never overwrite an existing file with empty export.
    // If SemanticMemory has 0 entities (e.g. never populated, migration incomplete),
    // writing would destroy manually-curated MEMORY.md content.
    // A store whose entities were all filtered out still rewrites a file this
    // exporter generated, so stale snapshots cannot outlive the filter; a
    // hand-curated file (no generated marker) is never overwritten.
    if (result.entityCount === 0 && fs.existsSync(filePath)
      && (result.excludedCount === 0 || !fs.readFileSync(filePath, 'utf-8').includes('Auto-generated from SemanticMemory'))) {
      const fileSizeBytes = fs.statSync(filePath).size;
      return { ...result, filePath, fileSizeBytes };
    }

    // Ensure parent directory exists
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const kept = this.includeFooter && fs.existsSync(filePath)
      ? notesToKeep(fs.readFileSync(filePath, 'utf-8'))
      : '';
    fs.writeFileSync(filePath, kept ? `${result.markdown}\n${kept}\n` : result.markdown, 'utf-8');

    const fileSizeBytes = fs.statSync(filePath).size;

    return {
      ...result,
      filePath,
      fileSizeBytes,
    };
  }

  // ─── Private ────────────────────────────────────────────────────

  /**
   * Group entities by domain, then by type within each domain.
   * Returns a map: domain -> type -> entities[]
   */
  private groupEntities(
    entities: MemoryEntity[],
  ): Record<string, Record<string, MemoryEntity[]>> {
    const grouped: Record<string, Record<string, MemoryEntity[]>> = {};

    for (const entity of entities) {
      const domain = entity.domain ?? '_general';
      if (!grouped[domain]) grouped[domain] = {};
      if (!grouped[domain][entity.type]) grouped[domain][entity.type] = [];
      grouped[domain][entity.type].push(entity);
    }

    return grouped;
  }

  /**
   * Render grouped entities to markdown.
   */
  private renderMarkdown(
    grouped: Record<string, Record<string, MemoryEntity[]>>,
  ): string {
    const lines: string[] = [];

    // Header
    lines.push(`# ${this.agentName} Memory`);
    lines.push('');

    // Sort domains: known domains in order, then unknown, then _general last
    const domains = Object.keys(grouped).sort((a, b) => {
      if (a === '_general') return 1;
      if (b === '_general') return -1;
      const aIdx = DOMAIN_ORDER.indexOf(a);
      const bIdx = DOMAIN_ORDER.indexOf(b);
      if (aIdx === -1 && bIdx === -1) return a.localeCompare(b);
      if (aIdx === -1) return 1;
      if (bIdx === -1) return -1;
      return aIdx - bIdx;
    });

    for (const domain of domains) {
      const types = grouped[domain];
      const domainLabel = domain === '_general'
        ? 'General Knowledge'
        : DOMAIN_LABELS[domain] ?? this.capitalize(domain);

      lines.push(`## ${domainLabel}`);
      lines.push('');

      // Sort types within domain
      const typeKeys = Object.keys(types).sort((a, b) => {
        const aIdx = TYPE_ORDER.indexOf(a as EntityType);
        const bIdx = TYPE_ORDER.indexOf(b as EntityType);
        if (aIdx === -1 && bIdx === -1) return a.localeCompare(b);
        if (aIdx === -1) return 1;
        if (bIdx === -1) return -1;
        return aIdx - bIdx;
      });

      for (const type of typeKeys) {
        const entities = types[type];
        if (entities.length === 0) continue;

        // Only show type subheading if there are multiple types in this domain
        if (typeKeys.length > 1) {
          const typeLabel = TYPE_LABELS[type as EntityType] ?? this.capitalize(type);
          lines.push(`### ${typeLabel}`);
          lines.push('');
        }

        for (const entity of entities) {
          lines.push(this.renderEntity(entity, typeKeys.length > 1));
        }
      }
    }

    // Footer
    if (this.includeFooter) {
      lines.push('---');
      lines.push('');
      const totalEntities = Object.values(grouped)
        .flatMap(d => Object.values(d))
        .reduce((sum, arr) => sum + arr.length, 0);
      lines.push(`*Auto-generated from SemanticMemory (${totalEntities} entities across ${domains.length} domains). Last generated: ${new Date().toISOString()}*`);
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * Render a single entity to markdown.
   */
  private renderEntity(entity: MemoryEntity, hasTypeHeader: boolean): string {
    const lines: string[] = [];

    // Use H4 if under a type subheading, H3 if not
    const headingLevel = hasTypeHeader ? '####' : '###';
    lines.push(`${headingLevel} ${entity.name}`);

    // Content — use as-is (it's already markdown from MemoryMigrator or direct entry)
    if (entity.content) {
      lines.push(entity.content);
    }

    // Tags inline if present
    if (entity.tags.length > 0) {
      lines.push(`*Tags: ${entity.tags.join(', ')}*`);
    }

    lines.push('');
    return lines.join('\n');
  }

  private capitalize(s: string): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
}
