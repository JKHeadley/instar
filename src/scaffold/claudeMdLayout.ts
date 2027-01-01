/**
 * CLAUDE.md reference layout (docs/specs/claude-md-reference-layout.md).
 *
 * `generateClaudeMd()` (plus the migrator's append chain) produces the FULL agent
 * awareness document — ~570k characters by 2026-11. Claude Code loads CLAUDE.md
 * into every session, so this module splits the full document into:
 *
 *   1. a small CORE block (always-needed rules + a "when X, read Y" dispatch
 *      table) written into CLAUDE.md between two markers, and
 *   2. topic reference files under `.instar/reference/` (plus INDEX.md) that the
 *      agent reads on demand.
 *
 * Pure string functions only — the file I/O lives in PostUpdateMigrator.
 * Every unit of the full document lands in exactly one output (tested).
 */

import crypto from 'node:crypto';

export const CLAUDE_MD_CORE_START =
  '<!-- instar:claude-md-core:start — written by instar and rewritten on every update. Put your own notes BELOW the end marker; instar keeps them (it only takes back out instar sections an older instar version appends there later; a section with an instar:keep comment line is never moved). Off switch: claudeMd.layout "full" in .instar/config.json -->';
export const CLAUDE_MD_CORE_START_PREFIX = '<!-- instar:claude-md-core:start';
export const CLAUDE_MD_CORE_END = '<!-- instar:claude-md-core:end -->';

/** Agent-home-relative directory holding the generated reference files. */
export const REFERENCE_DIR_REL = '.instar/reference';
/** First line of every generated reference file — the ownership mark. */
export const REFERENCE_FILE_HEADER = '<!-- instar:generated-reference — rewritten by instar on every update; do not edit (put your own notes in CLAUDE.md below the instar block) -->';
/** Where the pre-conversion CLAUDE.md is kept (agent-home relative). Written once. */
export const CLAUDE_MD_LEGACY_BACKUP_REL = '.instar/CLAUDE.md.before-reference-layout.md';

/**
 * Size budget for the generated core (CLAUDE.md). Claude Code warns above 150,000
 * (measured, Claude Code 2.1.317); the margin leaves room for an agent's own kept
 * sections (real agents keep 19-26k).
 *
 * Raised 80,000 -> 84,000 on 2026-11-14. Measured that day: core 79,266 (65.4k on
 * 2026-11-03). The growth is rows features add under core headings; the largest are
 * "Registry First" (12.5k) and "Feature Proactivity" (6.4k). That left 734 characters,
 * and twelve open changes each add a row (measured alone, each brought the core to
 * between 79,280 and 79,375), so the later ones to merge would fail on size alone.
 * 84,000 leaves room for that queue and 66k under the warning. The lasting fix is to
 * keep rows short (detail belongs in the reference section), not to raise this again.
 *
 * 2026-11-18: the core reached 83,999 after an update and fourteen open changes failed on
 * size alone. Not raised. The long "Registry First" and "Feature Proactivity" rows were cut
 * to a trigger plus a first step, and their full text moved, unchanged, to the "Lookup
 * details" section of the template (a reference section): core 77,899 after an update.
 * tests/unit/claude-md-core-headroom.test.ts now fails before the limit is reached (a row
 * over 400 characters under those two headings, or less than 2,000 characters free).
 */
export const CLAUDE_MD_CORE_BUDGET_CHARS = 84_000;

/**
 * Headings whose sections stay in CLAUDE.md (prefix match on the heading text
 * without the leading #s). Everything else goes to a reference file. Growing
 * this list grows every session's context — the budget test guards it.
 */
export const CLAUDE_MD_CORE_HEADINGS: readonly string[] = [
  'Agent-speed deadlines',
  'Who I Am',
  'Identity Files',
  'Operator handoff',
  'Two Memory Systems',
  'Identity Hooks',
  'Compaction Survival',
  'Quick Dispatch',
  'Agent-as-Interface Principle',
  'Agent Infrastructure',
  'Runtime',
  'API Authentication',
  'Reporting Issues & Feedback',
  'Self-Discovery',
  'Building New Capabilities',
  'Execution Context',
  'Core Principles',
  'Anti-Patterns to Override',
  'Conversational Tone',
  'Evidence Hierarchy',
  'Standing Ground',
  'Self-Diagnosis',
  // How to answer a message: needed on every turn of a messaging session.
  'Telegram Relay',
  'iMessage Relay',
  'Session Continuity (CRITICAL)',
  // Rules applied on every turn, not looked up: traps go unnoticed from inside
  // them, proactive triggers fire on what the user says, and the state-file map
  // answers questions before any search.
  'Gravity Wells',
  'Feature Proactivity',
  'Registry First',
  'Outbound Message Gate',
  'Cross-Agent Communication Discipline',
  'If I am the session standing down',
  // Holds the identity-pinned Context-Death Self-Stop rule, which applies exactly
  // when the agent is about to stop — the moment it would not go and read a file.
  'Critical Anti-Patterns',
];

/**
 * Core headings whose sub-sections are classified on their own (the template
 * nests every feature card under "Agent Infrastructure"). A sub-section of any
 * other core heading must itself be on CLAUDE_MD_CORE_HEADINGS — a test fails
 * otherwise, so splitting a core section never happens silently.
 */
export const CLAUDE_MD_CORE_CONTAINER_HEADINGS: readonly string[] = ['Agent Infrastructure'];

export interface ReferenceTopic {
  /** File name under REFERENCE_DIR_REL. */
  file: string;
  /** Title of the reference file. */
  title: string;
  /** Dispatch-table "when" text (plain words). */
  when: string;
  /** Lower-case substrings matched against a unit's title (first topic wins). */
  keywords: readonly string[];
}

/** Ordered: the first topic whose keyword matches a unit title wins. */
export const REFERENCE_TOPICS: readonly ReferenceTopic[] = [
  {
    file: 'principles-and-practices.md',
    title: 'Principles and working practices',
    when: 'checking the Registry First table, gravity wells (traps), feature proactivity, architecture lookups, web fetching, browser obstacles, agent removal',
    keywords: ['registry first', 'gravity well', 'feature proactivity', 'architecture knowledge', 'web content fetching', 'browser automation', 'remote control', 'agent removal', 'feedback loop', 'innovation detection', '" trap', 'serendipity', 'homeostasis', 'intent engineering'],
  },
  {
    file: 'mobile-app.md',
    title: 'The Instar iPhone app',
    when: 'pairing a phone, the Instar iPhone app, app conversations and media, push notifications',
    keywords: ['mobile', 'iphone', 'instar app', 'app conversation', 'pairing a phone', 'push notification'],
  },
  {
    file: 'agent-to-agent.md',
    title: 'Talking to other agents (Threadline, A2A)',
    when: 'messaging or pairing with another agent, Threadline, A2A delivery, relay, peer trust, agent identity',
    keywords: ['threadline', 'a2a', 'agent-to-agent', 'cross-agent', 'peer', 'relay', 'verified pairing', 'connecting to another agent', 'canonical identity', 'trust model', 'trust audit', 'routing fingerprint', 'one identity across', 'agent-signature', 'coordination mandate', 'reviewexchange'],
  },
  {
    file: 'messaging.md',
    title: 'Messaging: Telegram, Slack, WhatsApp, iMessage, notices',
    when: 'sending or receiving Telegram/Slack/WhatsApp/iMessage messages, topics, outbound review, attention items, notices, private views, publishing',
    keywords: ['telegram', 'slack', 'whatsapp', 'imessage', 'message', 'outbound', 'notification', 'attention', 'topic', 'notice', 'standby', 'publishing', 'private view', 'agent updates', 'sender', 'relationships'],
  },
  {
    file: 'machines.md',
    title: 'Multiple machines, the pool, and this machine',
    when: 'running on more than one machine, moving a conversation, the mesh, leases, machine load, git sync, secrets across machines, remote desktop',
    keywords: ['machine', 'mesh', 'pool', 'lease', 'rope', 'failover', 'write admission', 'git sync', 'working-set', 'coherence journal', 'one memory', 'follow-me', 'secret sync', 'seamless', 'placement', 'desktop', 'restart care', 'cold-start', 'lifeline'],
  },
  {
    file: 'accounts-and-models.md',
    title: 'Accounts, quota, models and frameworks',
    when: 'subscription accounts, quota and usage limits, sign-in problems, credentials, model or framework routing, spend, Codex, browser profiles',
    keywords: ['subscription', 'quota', 'codex', 'credential', 'login', 'token', 'routing', 'money', 'spend', 'doorway', 'model', 'framework', 'grok', 'topic profile', 'playwright', 'anthropic', 'ultracode', 'mcp', 'secret drop'],
  },
  {
    file: 'sessions-and-jobs.md',
    title: 'Sessions, jobs and the scheduler',
    when: 'starting or ending sessions, why a session vanished, scheduled jobs, scripts, stalls, compaction and context recovery, hooks',
    keywords: ['session', 'job', 'schedul', 'reaper', 'reap-log', 'stall', 'compaction', 'context', 'watchdog', 'script', 'skip ledger', 'handoff', 'hook', 'clock', 'permission-prompt', 'dispatch system', 'event stream', 'server status'],
  },
  {
    file: 'autonomy-and-commitments.md',
    title: 'Autonomy, commitments and follow-through',
    when: 'autonomous runs, promises and commitments, progress messages, approvals and authorization, blockers, apprenticeship',
    keywords: ['autonom', 'commitment', 'promise', 'beacon', 'follow-through', 'honest progress', 'approval', 'mandate', 'authorization', 'blocker', 'self-unblock', 'throughput', 'real-check', 'scope-accretion', 'apprenticeship', 'carries the loop', 'standing down', 'stand-down', 'loop', 'context-death'],
  },
  {
    file: 'dashboard-and-web.md',
    title: 'Dashboard, tunnel, files and browsers',
    when: 'the dashboard or console, sharing a link, the tunnel, the file viewer, browser and Chrome tasks, backups',
    keywords: ['dashboard', 'tunnel', 'file viewer', 'console', 'browser', 'chrome', 'web', 'backup', 'memory search', 'live insights', 'process health'],
  },
  {
    file: 'safety-and-monitoring.md',
    title: 'Safety guards and monitoring',
    when: 'guards and sentinels, health checks, coherence and external-operation gates, resource use, spawn caps, LLM decision quality, self-healing',
    keywords: ['guard', 'sentinel', 'health', 'coherence', 'external operation', 'resource', 'spawn cap', 'backpressure', 'load', 'quality meter', 'benchmark', 'metrics', 'tcc', 'hog', 'emergency', 'version-skew', 'self-heal', 'sleep/wake', 'flood', 'duplicate', 'gate', 'posture', 'identity recovery', 'recovery', 'escalation', 'trust levels'],
  },
  {
    file: 'development-and-updates.md',
    title: 'Development, testing and updates',
    when: 'worktrees, tests and Local Verify, releases and updates, CI and merges, the cartographer, feedback processing, skills and scripts',
    keywords: ['worktree', 'test', 'local verify', 'release', 'ci health', 'green-pr', 'cartographer', 'standards', 'feedback', 'update', 'failure-learning', 'review', 'cutover', 'native hook', 'skills', 'scripts', 'audit', 'throwaway', 'project map', 'org-intent', 'topic-project'],
  },
  {
    file: 'learning-and-memory.md',
    title: 'Learning, memory and self-evolution',
    when: 'memory, preferences and corrections, the evolution and learning queues, the playbook, Jev, growth and maturation, parallel work',
    keywords: ['evolution', 'learning', 'playbook', 'memory', 'preference', 'correction', 'jev', 'intent', 'capability gaps', 'growth', 'maturation', 'ideas', 'queue pace', 'dsar', 'action queue', 'agent registry', 'parallel-work', 'self-evolution'],
  },
];

export const OTHER_TOPIC: ReferenceTopic = {
  file: 'other.md',
  title: 'Other capabilities',
  when: 'anything not covered above',
  keywords: [],
};

export interface AwarenessUnit {
  /** The line that starts the unit ('' for the preamble). */
  titleLine: string;
  /** Normalised title (no #s / ** / trailing description). */
  title: string;
  /** Heading level 2–6, or 0 for a bold-lead feature paragraph, -1 for preamble. */
  level: number;
  /** Exact text of the unit (including its trailing newline(s)). */
  text: string;
}

const HEADING_RE = /^(#{2,6}) (.+)$/;
// A column-0 bold-lead feature paragraph: **Name** — ..., optionally with a
// parenthetical between the bold name and the dash.
const BOLD_LEAD_RE = /^\*\*([^*\n]{2,}?)\*\*(?:\s*\([^)\n]*\))?\s*—/;

/** Normalise a unit title for matching. */
export function normaliseTitle(raw: string): string {
  return raw
    .replace(/^#+\s*/, '')
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Split a markdown document into units. Concatenating `units.map(u => u.text)`
 * returns the input exactly. The first unit is the preamble (level -1), which may be ''.
 */
export function parseAwarenessUnits(doc: string): AwarenessUnit[] {
  const lines = doc.split('\n');
  const units: AwarenessUnit[] = [{ titleLine: '', title: '', level: -1, text: '' }];
  // Open fence: its character (` or ~) and length; closed by a line of the same
  // character at least as long (CommonMark).
  let fence: { ch: string; len: number } | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isLast = i === lines.length - 1;
    const piece = isLast ? line : line + '\n';
    const trimmed = line.trimStart();
    let start: { level: number; title: string } | null = null;
    if (!fence) {
      const h = HEADING_RE.exec(line);
      if (h) start = { level: h[1].length, title: h[2] };
      else {
        const b = BOLD_LEAD_RE.exec(line);
        if (b) start = { level: 0, title: b[1] };
      }
    }
    const fm = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fm) {
      const ch = fm[1][0];
      const len = fm[1].length;
      if (!fence) fence = { ch, len };
      else if (ch === fence.ch && len >= fence.len && trimmed.slice(len).trim() === '') fence = null;
    }
    if (start) {
      units.push({ titleLine: line, title: normaliseTitle(start.title), level: start.level, text: piece });
    } else {
      units[units.length - 1].text += piece;
    }
  }
  return units;
}

function isCoreHeading(title: string): boolean {
  return CLAUDE_MD_CORE_HEADINGS.some(h => title.startsWith(h.toLowerCase()));
}

function isCoreContainerHeading(title: string): boolean {
  return CLAUDE_MD_CORE_CONTAINER_HEADINGS.some(h => title.startsWith(h.toLowerCase()));
}

function topicMatch(title: string): ReferenceTopic | null {
  return REFERENCE_TOPICS.find(tp => tp.keywords.some(k => title.includes(k))) ?? null;
}

export interface ReferencePart {
  /** File name under REFERENCE_DIR_REL. */
  file: string;
  /** Units' text in document order (without header). */
  body: string;
  /** Unit titles (display form) in document order. */
  titles: string[];
}

export interface SplitResult {
  ownTopics?: ReferenceTopic[];
  /** The preamble of the full document (e.g. "# CLAUDE.md — Name"). */
  preamble: string;
  /** Core units' text in document order. */
  coreBody: string;
  /** Topic file name → units' text in document order (without header). */
  referenceBodies: Map<string, string>;
  /** Topic file name → unit titles (display form) in document order. */
  referenceTitles: Map<string, string[]>;
  /**
   * Topic file name → the files it is written as. A topic over
   * MAX_REFERENCE_FILE_CHARS is cut at unit boundaries into `name.md`,
   * `name-2.md`, ... so one Read of a file stays well inside a tool call.
   */
  referenceParts: Map<string, ReferencePart[]>;
  /** Headings nested inside a core section but not on the core allowlist (should be empty). */
  nestedOutsideCore: string[];
}

/** Largest reference file (characters, about 10k tokens). Bigger topics are cut into parts. */
export const MAX_REFERENCE_FILE_CHARS = 40_000;

/** Display form of a unit's title for INDEX.md. */
function displayTitle(u: AwarenessUnit): string {
  const raw = u.level > 0
    ? u.titleLine.replace(/^#+\s*/, '')
    : (BOLD_LEAD_RE.exec(u.titleLine)?.[1] ?? u.title);
  const clean = raw.replace(/\*\*/g, '').trim();
  return clean.length > 140 ? clean.slice(0, 137) + '...' : clean;
}

/** Short feature name for the core's always-loaded feature list. */
function shortName(display: string): string {
  const cut = display.split(/ \(| — | - |: /)[0].replace(/`/g, '').trim();
  return cut.length > 60 ? cut.slice(0, 57) + '...' : cut;
}

function partFileName(topicFile: string, index: number): string {
  return index === 0 ? topicFile : topicFile.replace(/\.md$/, `-${index + 1}.md`);
}

export interface OwnSection {
  topic: ReferenceTopic;
  markdown: string;
}

/** Only canonical core headings can supply a file name. Ignore ambiguous base titles. */
export function ownSectionTargets(full: string): Map<string, ReferenceTopic> {
  const targets = new Map<string, ReferenceTopic>();
  const seen = new Set<string>();
  for (const u of parseAwarenessUnits(full)) {
    if (u.level <= 0 || !isCoreHeading(u.title)) continue;
    const key = baseTitle(u.title);
    const slug = key.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const file = slug + '.md';
    if (!slug || slug === 'index' || allTopics().some(t => t.file === file)) continue;
    if (seen.has(key)) {
      targets.delete(key);
      continue;
    }
    seen.add(key);
    const title = displayTitle(u);
    targets.set(key, { file, title, when: title, keywords: [] });
  }
  return targets;
}

export type OwnSections = ReadonlyMap<string, OwnSection>;

export function splitAwareness(full: string, own?: OwnSections): SplitResult {
  const units = parseAwarenessUnits(full);
  const preamble = units[0].text;
  let enclosingCore = false;
  const ownTopics: ReferenceTopic[] = [];
  let replacement: OwnSection | undefined;
  // Topic of the nearest enclosing heading unit (for bold-lead paragraphs).
  let enclosingTopic: ReferenceTopic = OTHER_TOPIC;
  // Open heading ancestry: a generic sub-section of a reference section
  // ("What It Does", "Restrictions") follows its nearest ancestor's file so it
  // keeps its context.
  const stack: Array<{ level: number; topic: ReferenceTopic | null; core: boolean; container: boolean }> = [];
  let coreBody = '';
  const nestedOutsideCore: string[] = [];
  const topicUnits = new Map<string, Array<{ text: string; title: string; cuttable: boolean }>>();
  for (const u of units.slice(1)) {
    let topic: ReferenceTopic | null = null;
    if (u.level > 0) {
      while (stack.length && stack[stack.length - 1].level >= u.level) stack.pop();
      const parent = stack[stack.length - 1];
      const container = isCoreContainerHeading(u.title);
      enclosingCore = isCoreHeading(u.title);
      replacement = enclosingCore ? own?.get(baseTitle(u.title)) : undefined;
      // A sub-heading nested inside a core section that is not itself on the
      // allowlist is reported (tests fail on it in the canonical document), not
      // pulled into the core: an instar section appended at the end of the file
      // after a trailing core heading must not silently grow every session.
      if (!enclosingCore && parent && parent.core && !parent.container) nestedOutsideCore.push(u.title);
      if (!enclosingCore) {
        const ancestor = [...stack].reverse().find(x => x.topic !== null);
        // A #### (or deeper) heading is part of its parent section: it always
        // goes to the parent's file, even when its own title matches another topic.
        topic = (u.level >= 4 && ancestor?.topic) ? ancestor.topic : (topicMatch(u.title) ?? ancestor?.topic ?? OTHER_TOPIC);
        enclosingTopic = topic;
      }
      stack.push({ level: u.level, topic, core: enclosingCore, container });
    }
    if (enclosingCore) {
      if (!replacement) {
        coreBody += u.text;
        continue;
      }
      // Bold-lead units (including the individual traps) belong to the
      // preceding core heading until the next heading, just as in the core.
      const { topic, markdown } = replacement;
      if (u.level > 0) {
        coreBody += markdown.replace(/\n*$/, '\n\n');
        ownTopics.push(topic);
        topicUnits.set(topic.file, []);
      }
      topicUnits.get(topic.file)!.push({ text: u.text, title: displayTitle(u), cuttable: false });
      continue;
    }
    // A bold-lead paragraph inside a #### (or deeper) sub-section is part of it:
    // same file, same part. Elsewhere bold-leads are independent feature entries.
    const insideSubsection = u.level === 0 && (stack[stack.length - 1]?.level ?? 0) >= 4;
    if (!topic) topic = insideSubsection ? enclosingTopic : (topicMatch(u.title) ?? enclosingTopic);
    const list = topicUnits.get(topic.file) ?? [];
    // Parts are never cut before a #### (or deeper) heading or inside one, so a
    // sub-section never lands in a different part from its section.
    list.push({ text: u.text, title: displayTitle(u), cuttable: u.level > 0 ? u.level < 4 : !insideSubsection });
    topicUnits.set(topic.file, list);
  }
  const referenceBodies = new Map<string, string>();
  const referenceTitles = new Map<string, string[]>();
  const referenceParts = new Map<string, ReferencePart[]>();
  for (const [file, list] of topicUnits) {
    referenceBodies.set(file, list.map(x => x.text).join(''));
    referenceTitles.set(file, list.map(x => x.title));
    const parts: ReferencePart[] = [];
    let cur: ReferencePart = { file: partFileName(file, 0), body: '', titles: [] };
    for (const x of list) {
      if (x.cuttable && cur.body.length > 0 && cur.body.length + x.text.length > MAX_REFERENCE_FILE_CHARS) {
        parts.push(cur);
        cur = { file: partFileName(file, parts.length), body: '', titles: [] };
      }
      cur.body += x.text;
      cur.titles.push(x.title);
    }
    parts.push(cur);
    referenceParts.set(file, parts);
  }
  return { preamble, coreBody, referenceBodies, referenceTitles, referenceParts, nestedOutsideCore, ...(ownTopics.length ? { ownTopics } : {}) };
}

function allTopics(split?: SplitResult): ReferenceTopic[] {
  return [...REFERENCE_TOPICS, OTHER_TOPIC, ...(split?.ownTopics ?? [])];
}

/**
 * Ceiling on the rendered "Capabilities in the reference files" list
 * (characters, including topic prefixes and overflow lines). Without it every
 * new awareness entry grows the always-loaded core by its name, and unrelated
 * changes go red on the core-headroom test (spec amendment (a), CMT-3230).
 */
export const CAPABILITY_LIST_BUDGET_CHARS = 6_000;

/** Every topic line names at least this many capabilities (when it has them). */
export const CAPABILITY_LIST_TOPIC_FLOOR = 3;

/**
 * Short names an agent must see without looking anything up. They are always
 * named in the core, ahead of document order, even past their topic's share.
 * Any reviewed change may add one; a test fails when an entry matches no unit,
 * and when the allowlist alone no longer fits the budget.
 */
export const CORE_NAMED_CAPABILITIES: readonly string[] = [
  'Secret Drop',
  'Private Viewing',
  'Publishing',
  'Telegram',
  'Work Board',
  'Commitments & Follow-Through',
  'Job Scheduler',
  'Sessions',
  'Dashboard',
  'Backup System',
  'Feedback System',
  'Threadline Network',
  'Capabilities',
  'Conversation Search',
  // Core rows end with "(→ Lookup details)", so the section they point at must be named.
  'Lookup details',
  // Every awareness entry file renders under this section, so the agent must see that it exists.
  'Feature notes',
];

export interface CapabilityListLine {
  topic: ReferenceTopic;
  /** Short names named in the core, in render order. */
  named: string[];
  /** Short names left to INDEX.md. */
  omitted: string[];
  /** The rendered line. */
  line: string;
}

/**
 * The bounded capability list: one line per topic. Inside a topic, allowlisted
 * names come first, then document order (the canonical template's order, so
 * every agent of one version gets the same list), until the topic's share of
 * the budget is spent. Shares are measured in characters, proportional to the
 * topic's name count, with a floor of CAPABILITY_LIST_TOPIC_FLOOR names. A
 * topic that does not fit says how many more it holds and which files list them.
 */
export function capabilityListLines(split: SplitResult): CapabilityListLine[] {
  const topics = allTopics().filter(t => split.referenceParts.has(t.file));
  const core = new Set(CORE_NAMED_CAPABILITIES);
  const all = topics.map(t => [...new Set((split.referenceTitles.get(t.file) ?? []).map(shortName))]);
  const prefix = (t: ReferenceTopic) => `- **${t.title}**: `;
  const overflow = (t: ReferenceTopic, n: number) => {
    const parts = split.referenceParts.get(t.file)!.map(p => `\`${p.file}\``).join(', ');
    return `; and ${n} more, listed under ${parts} in INDEX.md`;
  };
  const render = (t: ReferenceTopic, named: string[], omitted: number) =>
    `${prefix(t)}${named.join('; ')}${omitted > 0 ? overflow(t, omitted) : ''}.`;
  const full = topics.map((t, i) => render(t, all[i], 0));
  if (full.join('\n').length <= CAPABILITY_LIST_BUDGET_CHARS) {
    return topics.map((t, i) => ({ topic: t, named: all[i], omitted: [], line: full[i] }));
  }
  // Fixed cost of each line: its prefix, a worst-case overflow suffix, the full
  // stop and the newline. What is left is shared out for names.
  const fixed = topics.reduce((sum, t, i) => sum + prefix(t).length + overflow(t, all[i].length).length + 2, 0);
  const forNames = Math.max(0, CAPABILITY_LIST_BUDGET_CHARS - fixed);
  const totalNames = all.reduce((sum, names) => sum + names.length, 0);
  return topics.map((t, i) => {
    const names = all[i];
    const share = Math.floor(forNames * names.length / Math.max(1, totalNames));
    const ordered = [...names.filter(n => core.has(n)), ...names.filter(n => !core.has(n))];
    const named: string[] = [];
    let used = 0;
    for (const n of ordered) {
      const cost = n.length + 2;
      const mustName = core.has(n) || named.length < CAPABILITY_LIST_TOPIC_FLOOR;
      if (!mustName && used + cost > share) break;
      named.push(n);
      used += cost;
    }
    const kept = new Set(named);
    const omitted = names.filter(n => !kept.has(n));
    return { topic: t, named, omitted, line: render(t, named, omitted.length) };
  });
}

/** The dispatch section that ends the core block. */
export function renderDispatchSection(split: SplitResult): string {
  const topics = allTopics(split).filter(t => split.referenceParts.has(t.file));
  const fileList = (t: ReferenceTopic) => split.referenceParts.get(t.file)!
    .map(part => `\`${REFERENCE_DIR_REL}/${part.file}\``).join(', ');
  // A section with a file of its own is no longer named in the row of the topic it came from.
  const own = (split.ownTopics ?? []).map(t => baseTitle(normaliseTitle(t.title)));
  const when = (t: ReferenceTopic) => split.ownTopics?.includes(t)
    ? t.when : t.when.split(', ').filter(p => !own.some(o => p.toLowerCase().startsWith(o))).join(', ');
  const rows = topics.map(t => `| ${when(t)} | ${fileList(t)} |`);
  const features = capabilityListLines(split).map(l => l.line);
  return [
    '## Instar Reference — read on demand',
    '',
    `Most of my capabilities are described in reference files, not here, so every session starts small. The list below names the ones I most need and, for each topic, how many more it holds; \`${REFERENCE_DIR_REL}/INDEX.md\` lists every one. Before saying a capability does not exist, or before using one I have not used in this session, I read its section: \`${REFERENCE_DIR_REL}/INDEX.md\` says which file holds it, and \`grep -n '<name>' <file>\` finds the line to read from. A grep is word-match only: no hit means no literal match, not that the capability is missing, so I also check INDEX.md and \`GET /capabilities\` before concluding. These files are rewritten on every instar update.`,
    '',
    '| When the work touches | Read |',
    '|---|---|',
    ...rows,
    '',
    '### Capabilities in the reference files',
    '',
    ...features,
    '',
  ].join('\n');
}

/** The full text between (and including) the core markers. */
export function renderCoreRegion(full: string, layout: 'reference' | 'full' = 'reference', own?: OwnSections): string {
  if (layout === 'full') {
    return `${CLAUDE_MD_CORE_START}\n${full.replace(/\n*$/, '\n')}${CLAUDE_MD_CORE_END}\n`;
  }
  const split = splitAwareness(full, own);
  const body = (split.preamble + split.coreBody).replace(/\n*$/, '\n\n') + renderDispatchSection(split);
  return `${CLAUDE_MD_CORE_START}\n${body.replace(/\n*$/, '\n')}${CLAUDE_MD_CORE_END}\n`;
}

/** Reference file name → full file content (header included), plus INDEX.md. */
export function renderReferenceFiles(full: string, own?: OwnSections): Map<string, string> {
  const split = splitAwareness(full, own);
  const out = new Map<string, string>();
  const indexLines: string[] = [
    REFERENCE_FILE_HEADER,
    '# Instar reference — index',
    '',
    'Every capability section and the file that holds it. Read the file when a task needs the feature.',
    '',
  ];
  for (const t of allTopics(split)) {
    const parts = split.referenceParts.get(t.file);
    if (!parts) continue;
    parts.forEach((part, i) => {
      const partLabel = parts.length > 1 ? ` (part ${i + 1} of ${parts.length})` : '';
      out.set(part.file, `${REFERENCE_FILE_HEADER}\n# ${t.title}${partLabel}\n\n_When: ${t.when}._\n\n${part.body.replace(/\n*$/, '\n')}`);
      indexLines.push(`## ${part.file} — ${t.title}${partLabel}`, '');
      for (const title of part.titles) indexLines.push(`- ${title}`);
      indexLines.push('');
    });
  }
  out.set('INDEX.md', indexLines.join('\n'));
  return out;
}

export interface CoreRegionLocation {
  start: number;
  /** Index just past the end marker line (including its newline when present). */
  end: number;
}

/**
 * Locate the core region. Returns null when absent, 'broken' when only one
 * marker is present or they are out of order (the file is then left alone).
 */
export function findCoreRegion(content: string): CoreRegionLocation | null | 'broken' {
  const s = content.indexOf(CLAUDE_MD_CORE_START_PREFIX);
  const e = content.indexOf(CLAUDE_MD_CORE_END);
  if (s < 0 && e < 0) return null;
  if (s < 0 || e < 0 || e < s) return 'broken';
  if (content.indexOf(CLAUDE_MD_CORE_START_PREFIX, s + 1) >= 0 || content.indexOf(CLAUDE_MD_CORE_END, e + 1) >= 0) return 'broken';
  let end = e + CLAUDE_MD_CORE_END.length;
  if (content[end] === '\n') end += 1;
  return { start: s, end };
}

const TAIL_STAMP_RE = /^<!-- instar:claude-md-tail length=(\d+) sha256=([0-9a-f]{64}) -->\n/m;

function sha256Hex(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

/**
 * Put a fingerprint of the text below the end marker (as instar leaves it) on its
 * own line just before the end marker. It lives inside CLAUDE.md, so it travels
 * with the file to every machine of a synced agent; it is the evidence that later
 * text below the block was appended (by an older instar version).
 */
export function stampTail(region: string, tail: string): string {
  const clean = region.replace(TAIL_STAMP_RE, '');
  const at = clean.lastIndexOf(CLAUDE_MD_CORE_END);
  const stamp = `<!-- instar:claude-md-tail length=${tail.length} sha256=${sha256Hex(tail)} -->\n`;
  return clean.slice(0, at) + stamp + clean.slice(at);
}

/** The fingerprint stamped in a region, or null. */
export function readTailStamp(region: string): { length: number; sha256: string } | null {
  const m = TAIL_STAMP_RE.exec(region);
  return m ? { length: Number(m[1]), sha256: m[2] } : null;
}

/** A region without its fingerprint line (for "did the instar text change?" checks). */
export function withoutTailStamp(region: string): string {
  return region.replace(TAIL_STAMP_RE, '');
}

/** True when `tail` starts with exactly the text the stamp fingerprints. */
export function tailExtendsStamp(stamp: { length: number; sha256: string }, tail: string): boolean {
  return tail.length >= stamp.length && sha256Hex(tail.slice(0, stamp.length)) === stamp.sha256;
}

/** Replace the core region with `region` (which includes both markers). */
export function replaceCoreRegion(content: string, loc: CoreRegionLocation, region: string): string {
  return content.slice(0, loc.start) + region + content.slice(loc.end);
}

export interface LegacyExtraction {
  /** Operator-written text to keep in CLAUDE.md, in original order ('' if none). */
  kept: string;
  keptUnits: number;
  movedUnits: number;
  /** Display titles of kept units (for the migration report). */
  keptTitles: string[];
  /**
   * Moved units that held lines not in the current instar text (older instar
   * wording, or an operator's edit inside an instar section): title + those lines.
   */
  movedDiffering: Array<{ title: string; lines: string[] }>;
}

/** A line an operator puts in a section below the instar block so instar never moves it. */
export const CLAUDE_MD_KEEP_MARKER = '<!-- instar:keep -->';

const OWNED_LINE_FRACTION = 0.6;
/** Minimum verbatim-line share for a title match to count (below it: operator text under an instar title). */
const TITLE_MATCH_MIN_LINE_FRACTION = 0.4;

/**
 * A title without its trailing explanation: the text before the first " (",
 * " — " or ":" — so "Reap-Log — why a session vanished" and "Reap-log" match.
 */
export function baseTitle(normalised: string): string {
  return normalised.split(/ \(| — | - |:/)[0].trim();
}

/**
 * Decide which parts of a legacy (pre-layout) CLAUDE.md the operator wrote.
 * A unit is instar-owned when its normalised title is a unit title in the
 * canonical document and ≥40% of its lines appear verbatim (not for core
 * headings, which agents personalise), or when ≥60% of its non-empty lines
 * appear verbatim (trimmed) in the canonical document. Ambiguity resolves to KEEP.
 */
export function extractOperatorContent(legacy: string, canonicalFull: string, extraKnownText = ''): LegacyExtraction {
  // `extraKnownText`: other text instar itself writes into CLAUDE.md (e.g. the
  // migrator's append chain run over an empty document, which yields sections
  // the canonical document carries in a different form). Treated like canonical.
  const knownText = extraKnownText ? `${canonicalFull}\n${extraKnownText}` : canonicalFull;
  const canonicalUnits = parseAwarenessUnits(knownText);
  const canonicalTitles = new Set(canonicalUnits.slice(1).map(u => u.title));
  const canonicalBaseTitles = new Set(canonicalUnits.slice(1).map(u => baseTitle(u.title)).filter(b => b.length >= 6));
  const canonicalLines = new Set(
    knownText.split('\n').map(l => l.trim()).filter(l => l.length > 0),
  );
  const units = parseAwarenessUnits(legacy);
  let kept = '';
  let keptUnits = 0;
  let movedUnits = 0;
  const keptTitles: string[] = [];
  const movedDiffering: Array<{ title: string; lines: string[] }> = [];
  units.forEach((u, idx) => {
    // The document title line ("# CLAUDE.md — <name>") is instar's even when the
    // name's spelling changed since it was written.
    // A `#` heading line is not evidence: an operator section under an instar
    // title would otherwise score its own title as a matching line. (A bold-lead
    // paragraph's first line is its content, so it counts.)
    const isHeading = idx > 0 && u.level > 0;
    const lines = u.text.split('\n').map(l => l.trim())
      .filter(l => l.length > 0 && !(idx === 0 && /^# CLAUDE\.md\b/.test(l)))
      .filter((l, i) => !(isHeading && i === 0 && l === u.titleLine.trim()));
    if (lines.includes(CLAUDE_MD_KEEP_MARKER)) {
      kept += u.text.replace(/\n*$/, '\n\n');
      keptUnits++;
      keptTitles.push(idx === 0 ? '(text before the first heading)' : displayTitle(u));
      return;
    }
    if (lines.length === 0) {
      if (idx === 0) return;
      // A heading with no body: instar's only when instar has exactly that heading.
      if (canonicalTitles.has(u.title)) { movedUnits++; return; }
      kept += u.text.replace(/\n*$/, '\n\n');
      keptUnits++;
      keptTitles.push(displayTitle(u));
      return;
    }
    const lineFraction = lines.filter(l => canonicalLines.has(l)).length / lines.length;
    // A title match covers older wording of an instar section (a version's text
    // drifts; measured drift on real agents leaves ≥40% of lines verbatim). It
    // never applies to core headings ("Who I Am", "API Authentication", ...):
    // agents and operators personalise those, and their text must survive.
    const titleOwned = idx > 0
      && !isCoreHeading(u.title)
      && lineFraction >= TITLE_MATCH_MIN_LINE_FRACTION
      && (canonicalTitles.has(u.title) || canonicalBaseTitles.has(baseTitle(u.title)));
    const owned = titleOwned || lineFraction >= OWNED_LINE_FRACTION;
    if (owned) {
      if (idx > 0) movedUnits++;
      const differing = lines.filter(l => !canonicalLines.has(l));
      if (differing.length > 0) movedDiffering.push({ title: idx === 0 ? '(text before the first heading)' : displayTitle(u), lines: differing });
      return;
    }
    kept += u.text.replace(/\n*$/, '\n\n');
    keptUnits++;
    keptTitles.push(idx === 0 ? '(text before the first heading)' : displayTitle(u));
  });
  return { kept: kept.replace(/\n*$/, kept ? '\n' : ''), keptUnits, movedUnits, keptTitles, movedDiffering };
}

/** Agent-home-relative file listing lines of moved sections that differed from instar's text. */
export const CLAUDE_MD_DIFFERING_LINES_REL = '.instar/CLAUDE.md.differing-lines.md';

/** Body of the differing-lines review file (written once per conversion). */
export function renderDifferingLinesFile(items: Array<{ title: string; lines: string[] }>, when: string): string {
  const out = [
    '# Lines instar moved out of CLAUDE.md that differed from its current text',
    '',
    `Written ${when} when CLAUDE.md switched to the small layout. Each section below was instar's own, so its current text now lives in \`${REFERENCE_DIR_REL}/\`. These lines were in the old copy but not in instar's current text: usually older instar wording, sometimes an edit someone made by hand. Copy any line worth keeping into CLAUDE.md below the instar block (text there is kept; only instar's own sections are ever moved out of it), then delete this file. The whole old file is at \`${CLAUDE_MD_LEGACY_BACKUP_REL}\`.`,
    '',
  ];
  for (const it of items) {
    out.push(`## ${it.title}`, '');
    for (const l of it.lines) out.push(`    ${l}`);
    out.push('');
  }
  return out.join('\n');
}

/** One visible line below the instar block pointing at the differing-lines file. */
export function differingLinesPointer(count: number): string {
  return `Note from the CLAUDE.md layout change: ${count} instar section(s) of the previous CLAUDE.md held lines that differ from instar's current text (older wording, or hand edits). They are listed in \`${CLAUDE_MD_DIFFERING_LINES_REL}\`; copy anything worth keeping here, then delete this note.\n`;
}

/** A new-layout CLAUDE.md: the core region, then any kept operator text. */
export function renderLayoutClaudeMd(full: string, keptOperatorText: string, layout: 'reference' | 'full' = 'reference', note = '', own?: OwnSections): string {
  const region = renderCoreRegion(full, layout, own);
  if (!keptOperatorText.trim() && !note) return stampTail(region, '');
  const keptPart = keptOperatorText.trim()
    ? `<!-- Kept from the previous CLAUDE.md because instar did not write it. The whole previous file is at ${CLAUDE_MD_LEGACY_BACKUP_REL}. -->\n\n${keptOperatorText.replace(/\n*$/, '\n')}`
    : '';
  const tail = `\n${note ? note + (keptPart ? '\n' : '') : ''}${keptPart}`;
  return stampTail(region, tail) + tail;
}
