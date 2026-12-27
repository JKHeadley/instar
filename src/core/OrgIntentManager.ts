/**
 * OrgIntentManager — Parses and validates ORG-INTENT.md for organizational intent.
 *
 * The organizational intent layer sits above individual agent intent (AGENT.md).
 * Three-rule contract:
 *   1. Org constraints are mandatory — agents cannot override
 *   2. Org goals are defaults — agents can specialize
 *   3. Agent identity fills the rest — personality, style, domain expertise
 *
 * Storage: ORG-INTENT.md in the project's .instar/ directory.
 */

import fs from 'node:fs';
import path from 'node:path';
import { parseIdentityLayer, type OrgIdentity } from './OrgIntentIdentityLayer.js';
import { listItems, numbered, withoutComments, type NumberedLine } from './OrgIntentLines.js';

// ── Types ────────────────────────────────────────────────────────────

export interface OrgConstraint {
  text: string;
  source: 'org-intent';
}

export interface OrgGoal {
  text: string;
  source: 'org-intent';
  specializable: boolean; // always true for goals
}

export interface ParsedOrgIntent {
  name: string;
  constraints: OrgConstraint[];
  goals: OrgGoal[];
  values: string[];
  tradeoffHierarchy: string[];
  /** MTP Protocol layer 3 (EXO 3.0): why high-judgment humans stay + what we're not for. */
  identity?: OrgIdentity;
  /** `## Purpose` (docs/specs/org-pack-and-join.md §A): the organization's purpose line(s). */
  purpose?: string;
  /** `## Ask First`: things the agent asks its person about first. Not constraints: never blocking. */
  askFirst?: string[];
  /** `## Also In This Policy`: every other line of the policy, verbatim. */
  otherText?: string;
  raw: string;
}

/** What stands in the file and reaches no session. Places only, never the text. */
export interface OrgIntentNotPassedOn {
  /** Lines no part of the program reads. */
  lines: Array<{ section: string; line: number }>;
  /** Lines of `## Identity`: read when an action is checked, but not shown at a session start. */
  identityLines: number[];
}

export interface IntentConflict {
  orgConstraint: string;
  agentStatement: string;
  severity: 'error' | 'warning';
  description: string;
}

export interface IntentValidationResult {
  valid: boolean;
  conflicts: IntentConflict[];
  warnings: string[];
}

// ── Helpers ──────────────────────────────────────────────────────────

/**
 * Extract list items from a markdown section.
 * Recognizes lines starting with `- ` or `* `, with the lines right below that belong to them.
 * Skips HTML comments.
 */
const extractListItems = (section: NumberedLine[], taken: Set<number>): string[] => listItems(withoutComments(section), taken);

/**
 * Extract text between a specific ## heading and the next ## heading.
 * Returns the lines of the section (excluding the heading line itself). A second section of the same
 * name is read along when it follows directly; further down, behind another section, it is not read.
 */
function extractSection(content: string, sectionName: string): NumberedLine[] | null {
  let inSection = false;
  const sectionLines: NumberedLine[] = [];
  const sectionRe = new RegExp(`^##\\s+${escapeRegex(sectionName)}\\b`, 'i');

  for (const line of numbered(content)) {
    if (sectionRe.test(line.text)) {
      inSection = true;
      continue;
    }
    // Another ## heading (but not ###) ends the section
    if (inSection && /^##\s+/.test(line.text) && !/^###/.test(line.text)) {
      break;
    }
    if (inSection) {
      sectionLines.push(line);
    }
  }

  return sectionLines.length === 0 ? null : sectionLines;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Check if content is template-only (all HTML comments, no real text).
 */
function isTemplateOnly(content: string): boolean {
  const withoutComments = content.replace(/<!--[\s\S]*?-->/g, '');
  const withoutHeadings = withoutComments.replace(/^#+.*$/gm, '');
  return !withoutHeadings.trim();
}

// ── Keyword contradiction detection ──────────────────────────────────

/** Normalize text for keyword comparison. */
function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Extract the core action/subject from a constraint or statement.
 * For "Never share internal data" -> "share internal data"
 * For "Always validate inputs" -> "validate inputs"
 */
function extractCore(text: string): { negated: boolean; positiveCore: string } {
  const norm = normalize(text);

  // Check for negation patterns
  const negationPatterns = [
    /^never\s+(.+)/,
    /^do not\s+(.+)/,
    /^don t\s+(.+)/,
    /^must not\s+(.+)/,
    /^should not\s+(.+)/,
    /^cannot\s+(.+)/,
    /^must never\s+(.+)/,
    /^avoid\s+(.+)/,
    /^prohibit\s+(.+)/,
    /^no\s+(.+)/,
  ];

  for (const pattern of negationPatterns) {
    const match = norm.match(pattern);
    if (match) {
      return { negated: true, positiveCore: match[1].trim() };
    }
  }

  // Check for positive/mandatory patterns
  const positivePatterns = [
    /^always\s+(.+)/,
    /^must\s+(.+)/,
    /^should\s+(.+)/,
    /^require\s+(.+)/,
  ];

  for (const pattern of positivePatterns) {
    const match = norm.match(pattern);
    if (match) {
      return { negated: false, positiveCore: match[1].trim() };
    }
  }

  return { negated: false, positiveCore: norm };
}

/**
 * Check if two core phrases overlap significantly.
 * Uses word overlap heuristic.
 */
function coresOverlap(core1: string, core2: string): boolean {
  const words1 = new Set(core1.split(' ').filter(w => w.length > 2));
  const words2 = new Set(core2.split(' ').filter(w => w.length > 2));

  if (words1.size === 0 || words2.size === 0) return false;

  let overlap = 0;
  for (const w of words1) {
    if (words2.has(w)) overlap++;
  }

  // Require at least 2 overlapping words or >50% of the smaller set
  const minSize = Math.min(words1.size, words2.size);
  return overlap >= 2 || (overlap > 0 && overlap / minSize >= 0.5);
}

// ── Session-Start Formatter (Phase 2) ───────────────────────────────

/**
 * Render a `ParsedOrgIntent` into a session-start text block. Constraints
 * lead (most load-bearing), then goals, values, and tradeoff hierarchy.
 * Empty buckets are omitted. Used by the session-start hook and exposed via
 * `GET /intent/org/session-context`.
 *
 * Deterministic, single-newline-joined text — no LLM involvement — so it is
 * safe to inject directly into agent context at session boot.
 */
export function formatOrgIntentForSessionStart(intent: ParsedOrgIntent, opts: { outboundGateOn?: boolean } = {}): string {
  const lines: string[] = [];
  lines.push('=== ORGANIZATIONAL INTENT ===');
  lines.push(`Organization: ${intent.name}`);
  lines.push('');
  lines.push('This is your operating contract. Constraints are mandatory; goals are organizational defaults; values shape representation; the tradeoff hierarchy resolves ties.');
  if (intent.purpose) {
    lines.push('');
    lines.push('PURPOSE:');
    for (const l of intent.purpose.split('\n')) lines.push(`  ${l}`);
  }
  if (intent.constraints.length > 0) {
    lines.push('');
    // Say only what is running (docs/specs/org-pack-and-join.md §D "Honest session text").
    // Unknown counts as off: never claim enforcement that may not be running.
    lines.push(opts.outboundGateOn === true
      ? 'CONSTRAINTS (mandatory — outbound messages that break these are blocked by the message check):'
      : 'CONSTRAINTS (mandatory — these are rules you follow; nothing blocks them automatically yet):');
    for (const c of intent.constraints) lines.push(`  - ${c.text}`);
  }
  if (intent.askFirst && intent.askFirst.length > 0) {
    lines.push('');
    lines.push('ASK YOUR PERSON FIRST (ask before doing these, each time):');
    for (const a of intent.askFirst) lines.push(`  - ${a}`);
  }
  if (intent.goals.length > 0) {
    lines.push('');
    lines.push('GOALS (organizational defaults — specialize but never contradict):');
    for (const g of intent.goals) lines.push(`  - ${g.text}`);
  }
  if (intent.values.length > 0) {
    lines.push('');
    lines.push('VALUES (representation — keep these visible in how you communicate):');
    for (const v of intent.values) lines.push(`  - ${v}`);
  }
  if (intent.tradeoffHierarchy.length > 0) {
    lines.push('');
    lines.push('TRADEOFF HIERARCHY (when two values pull in opposite directions, the earlier entry wins):');
    intent.tradeoffHierarchy.forEach((t, i) => lines.push(`  ${i + 1}. ${t}`));
  }
  if (intent.otherText) {
    lines.push('');
    lines.push('ALSO IN THIS POLICY:');
    for (const l of intent.otherText.split('\n')) lines.push(`  ${l}`);
  }
  lines.push('');
  lines.push('=== END ORGANIZATIONAL INTENT ===');
  return lines.join('\n');
}

/** The one sentence of the file's own template. It says nothing about an organization. */
const TEMPLATE_SENTENCE = '> Shared purpose that all agents in this organization inherit.';

/** One line for a session start about what the file says and no session gets, or null when there is nothing to say. */
export function formatNotPassedOn(left: OrgIntentNotPassedOn): string | null {
  const list = (ns: number[]) => `${ns.length === 1 ? 'line' : 'lines'} ${ns.slice(0, 10).join(', ')}${ns.length > 10 ? ` and ${ns.length - 10} more` : ''}`;
  const parts: string[] = [];
  const n = left.lines.length;
  if (n) parts.push(`${n} ${n === 1 ? 'line' : 'lines'} of ORG-INTENT.md ${n === 1 ? 'is' : 'are'} not passed on: ${list(left.lines.map((l) => l.line))}.`);
  if (left.identityLines.length) parts.push(`Section Identity of ORG-INTENT.md is checked, but not shown at a session start: ${list(left.identityLines)}.`);
  return parts.length ? parts.join(' ') : null;
}

// ── Main Class ───────────────────────────────────────────────────────

export class OrgIntentManager {
  private orgIntentPath: string;

  constructor(private stateDir: string) {
    this.orgIntentPath = path.join(stateDir, 'ORG-INTENT.md');
  }

  /** Check if ORG-INTENT.md exists */
  exists(): boolean {
    return fs.existsSync(this.orgIntentPath);
  }

  /** Read and return raw content */
  readRaw(): string | null {
    if (!this.exists()) return null;
    try {
      return fs.readFileSync(this.orgIntentPath, 'utf-8');
    } catch {
      // @silent-fallback-ok — ORG-INTENT read returns null
      return null;
    }
  }

  /** What the file says and no session gets. Empty for a missing file, a clean one and an unfilled template. */
  notPassedOn(): OrgIntentNotPassedOn {
    const left: OrgIntentNotPassedOn = { lines: [], identityLines: [] };
    const raw = this.readRaw();
    if (!raw) return left;
    const taken = new Set<number>();
    this.parse(taken, raw);
    const identity = new Set<number>();
    parseIdentityLayer(raw, identity);
    let section = '';
    for (const { n, text } of withoutComments(numbered(raw))) {
      const heading = text.match(/^#{1,6}\s+(.*)/);
      if (heading) { if (!text.startsWith('###')) section = heading[1].trim(); continue; }
      if (!text.trim() || text.trim() === TEMPLATE_SENTENCE || taken.has(n)) continue;
      if (identity.has(n)) left.identityLines.push(n);
      else left.lines.push({ section, line: n });
    }
    return left;
  }

  /** Parse ORG-INTENT.md into structured data. `taken` collects the numbers of the lines a session gets. */
  parse(taken: Set<number> = new Set(), raw = this.readRaw()): ParsedOrgIntent | null {
    if (!raw) return null;

    // Check if the file is template-only (all comments, no real content)
    if (isTemplateOnly(raw)) return null;

    // Extract organization name from heading
    const nameMatch = raw.match(/^#\s+Organizational Intent:\s*(.+)$/m);
    const name = nameMatch ? nameMatch[1].trim() : 'Unknown';

    // Extract sections
    const constraintsSection = extractSection(raw, 'Constraints \\(Mandatory.*\\)') ?? extractSection(raw, 'Constraints');
    const goalsSection = extractSection(raw, 'Goals \\(Defaults.*\\)') ?? extractSection(raw, 'Goals');
    const valuesSection = extractSection(raw, 'Values');
    const tradeoffSection = extractSection(raw, 'Tradeoff Hierarchy');

    const constraints: OrgConstraint[] = constraintsSection
      ? extractListItems(constraintsSection, taken).map(text => ({ text, source: 'org-intent' as const }))
      : [];

    const goals: OrgGoal[] = goalsSection
      ? extractListItems(goalsSection, taken).map(text => ({ text, source: 'org-intent' as const, specializable: true }))
      : [];

    const values = valuesSection ? extractListItems(valuesSection, taken) : [];
    let tradeoffHierarchy = tradeoffSection ? extractListItems(tradeoffSection, taken) : [];
    // The Tradeoff Hierarchy is documented (and scaffolded by `instar intent org-init`)
    // as a single chained line — "Safety > Operator trust > Correctness > ..." — not a
    // bulleted list, so extractListItems returns []. Accept the chained form too so the
    // resolver actually sees the order. (exo3-harness mtp-tradeoff: was "no hierarchy".)
    if (tradeoffHierarchy.length === 0 && tradeoffSection) {
      const chain = withoutComments(tradeoffSection).find(l => /[>›»]/.test(l.text));
      if (chain) {
        taken.add(chain.n);
        tradeoffHierarchy = chain.text.trim().split(/\s*[>›»]\s*/).map(s => s.trim()).filter(Boolean);
      }
    }
    const identity = parseIdentityLayer(raw) ?? undefined;
    const plain = (sec: NumberedLine[] | null): string | undefined => {
      const t = sec?.map(l => l.text).join('\n').replace(/<!--[\s\S]*?-->/g, '').trim();
      if (t) for (const l of sec!) taken.add(l.n);
      return t ? t : undefined;
    };
    const purpose = plain(extractSection(raw, 'Purpose'));
    const askFirstSection = extractSection(raw, 'Ask First');
    const askFirst = askFirstSection ? extractListItems(askFirstSection, taken) : [];
    const otherText = plain(extractSection(raw, 'Also In This Policy'));

    // If all sections are empty after parsing, treat as template-only
    if (constraints.length === 0 && goals.length === 0 && values.length === 0 && tradeoffHierarchy.length === 0 && !identity
      && !purpose && askFirst.length === 0 && !otherText) {
      return null;
    }

    return {
      name, constraints, goals, values, tradeoffHierarchy, identity,
      ...(purpose ? { purpose } : {}), ...(askFirst.length ? { askFirst } : {}), ...(otherText ? { otherText } : {}),
      raw,
    };
  }

  /** Validate agent intent against org constraints (structural/heuristic) */
  validateAgentIntent(agentIntentContent: string): IntentValidationResult {
    const orgIntent = this.parse();
    const conflicts: IntentConflict[] = [];
    const warnings: string[] = [];

    if (!orgIntent) {
      return { valid: true, conflicts: [], warnings: ['No ORG-INTENT.md found or it contains no real content.'] };
    }

    if (!agentIntentContent.trim()) {
      return { valid: true, conflicts: [], warnings: ['Agent intent content is empty.'] };
    }

    // Extract all list items and sentences from agent intent
    const agentStatements = this.extractStatements(agentIntentContent);

    for (const constraint of orgIntent.constraints) {
      const orgCore = extractCore(constraint.text);

      for (const statement of agentStatements) {
        const agentCore = extractCore(statement);

        // Check for contradiction: one is negated and the other is positive,
        // and they share the same core subject
        if (orgCore.negated !== agentCore.negated && coresOverlap(orgCore.positiveCore, agentCore.positiveCore)) {
          conflicts.push({
            orgConstraint: constraint.text,
            agentStatement: statement,
            severity: 'error',
            description: `Agent statement "${statement}" contradicts org constraint "${constraint.text}"`,
          });
        }
      }
    }

    return {
      valid: conflicts.length === 0,
      conflicts,
      warnings,
    };
  }

  /**
   * Extract actionable statements from agent intent content.
   * Finds list items and sentences containing "never", "always", etc.
   */
  private extractStatements(content: string): string[] {
    const statements: string[] = [];
    const withoutComments = content.replace(/<!--[\s\S]*?-->/g, '');

    for (const line of withoutComments.split('\n')) {
      const trimmed = line.trim();

      // List items
      const listMatch = trimmed.match(/^[-*]\s+(.+)/);
      if (listMatch) {
        statements.push(listMatch[1].trim());
        continue;
      }

      // Sentences containing directive keywords (outside of headings)
      if (/^#/.test(trimmed)) continue;
      if (!trimmed) continue;

      const norm = normalize(trimmed);
      if (/\b(never|always|must|should not|do not|cannot|avoid|require)\b/.test(norm)) {
        statements.push(trimmed);
      }
    }

    return statements;
  }
}
