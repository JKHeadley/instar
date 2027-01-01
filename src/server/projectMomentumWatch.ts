/** Read-only project coverage. Nothing here becomes a node, a check result or an invitation to wake a session. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { foldProjectMomentum, type MomentumUnionEntry } from '../core/ProjectMomentumFold.js';
import { latestFreshness } from '../core/MomentumCaptureService.js';
import { scrubSecrets } from '../monitoring/scrubSecrets.js';
import type { Request } from 'express';
import { composeProjects, type RegistryTopics, type ProjectsDeps } from './workProjectsRoutes.js';
import type { ProjectMetricsService } from './ProjectMetricsService.js';

export interface WatchSources {
  visible: (topicId: number) => boolean | undefined;
  registry: () => RegistryTopics;
  tracked?: ProjectsDeps['projects'];
  boardFor?: ProjectsDeps['boardFor'];
  milestones: () => Promise<unknown>;
  measurement: (key: string) => ReturnType<ProjectMetricsService['summary']> | undefined;
}

export async function readSharedMilestones(stateDir: string): Promise<unknown> {
  const file = path.join(stateDir, 'project-metrics', 'milestones.json');
  const stat = await fs.stat(file);
  if (!stat.isFile() || stat.size > 256 * 1024) return null;
  return JSON.parse(await fs.readFile(file, 'utf8'));
}

const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const words = (x: unknown): x is string => typeof x === 'string' && !!x.trim() && x.length <= 600 && scrubSecrets(x) === x;
const origin = (x: unknown) => x === 'proposed-by-us' || x === 'yours';

function timing(due: string | null, now: number) {
  return due === null ? 'undated' : Date.parse(due) < now ? 'overdue' : 'upcoming';
}

/** The steps of one row, or null when anything in it can't be read. */
function readSteps(row: unknown) {
  if (!record(row) || !origin(row.origin) || !Array.isArray(row.steps) || !row.steps.length) return null;
  const noGoal = row.goal == null && row.goalOrigin == null;
  if (!noGoal && (!words(row.goal) || !origin(row.goalOrigin))) return null;
  const steps: Array<{ words: string; due: string | null }> = [];
  for (const step of row.steps) {
    if (!record(step) || !words(step.words)) return null;
    const due = step.due ?? null;
    if (due !== null && (typeof due !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(due) || !Number.isFinite(Date.parse(due)))) return null;
    steps.push({ words: step.words, due });
  }
  return { row, noGoal, steps };
}

// Attribution comes from the shared record. It says nothing about approval or completion.
function milestone(value: unknown, now: number) {
  const read = readSteps(value);
  if (!read) return null;
  const { row, noGoal, steps } = read;
  const dated = steps.filter((s) => s.due !== null).sort((a, b) => Date.parse(a.due!) - Date.parse(b.due!));
  const next = dated.find((s) => Date.parse(s.due!) >= now) ?? dated.at(-1) ?? steps[0];
  return { ...(noGoal ? {} : { goal: row.goal, goalOrigin: row.goalOrigin }), step: { ...next, timing: timing(next.due, now), origin: row.origin } };
}

function reading(d: WatchSources, key: string) {
  try {
    const value = d.measurement(key);
    if (value?.state === 'pending') return { state: 'pending' };
    if (value && words(value.headline)) return { state: 'ok', headline: value.headline, asOf: value.asOf };
  } catch { /* @silent-fallback-ok: explicitly unavailable below, the milestone remains visible */ }
  return { state: 'unavailable' };
}

/** A missing entry in a readable file means no step. A malformed entry means we cannot say. */
export function readableMilestones(source: unknown, key: string): boolean {
  return record(source) && source.schemaVersion === 1 && record(source.projects)
    && (!Object.hasOwn(source.projects, key) || readSteps(source.projects[key]) !== null);
}

/** The first step still ahead: the nearest day, else a step without one. A day that has passed is never "next". */
export function nextStep(source: unknown, key: string, now: number): { words: string; due: string | null } | undefined {
  if (!record(source) || source.schemaVersion !== 1 || !record(source.projects) || !Object.hasOwn(source.projects, key)) return undefined;
  const steps = readSteps(source.projects[key])?.steps ?? [];
  const ahead = steps.filter((s) => s.due !== null && Date.parse(s.due) >= now).sort((a, b) => Date.parse(a.due!) - Date.parse(b.due!));
  const step = ahead[0] ?? steps.find((s) => s.due === null);
  return step && { words: step.words, due: step.due };
}

export async function projectWatch(d: WatchSources, req: Request, paused: ((key: string) => boolean) | undefined,
    entries: readonly MomentumUnionEntry[], enrolled: ReadonlySet<string>, now: number, onlyKey?: string) {
  const unknown = { couldNotCheck: ['the active projects'], watched: null, missing: null, projects: [] };
  let source: Record<string, unknown> | null = null;
  try {
    const data = await d.milestones();
    if (record(data) && data.schemaVersion === 1 && record(data.projects)) source = data.projects;
  } catch { /* @silent-fallback-ok: report the unreadable source below and retain native coverage */ }
  try {
    const roster = d.registry();
    if (!paused || roster.couldNotCheck.length) return unknown;
    const keys = new Set(roster.topics.filter((t) => !t.paused).map((t) => t.conversationKey));
    const active = new Set<string>();
    const audienceUnknown = { ...unknown, couldNotCheck: ['who can see the projects'] };
    if (typeof d.visible !== 'function') return audienceUnknown;
    for (const key of keys) {
      if (!/^telegram:[1-9]\d{0,14}$/.test(key)) continue;
      let visible: boolean | undefined;
      try { visible = d.visible(Number(key.slice(9))); }
      catch { return audienceUnknown; } // @silent-fallback-ok: no count or identity on a failed audience check
      if (typeof visible !== 'boolean') return audienceUnknown;
      if (visible && !paused(key)) active.add(key);
    }
    // Match Work's exceptions for a decision on an earlier project, including a card beyond the page limit.
    const partOf = new Map([...(roster.partOf ?? [])].filter(([from, to]) => active.has(from) && active.has(to)));
    if (partOf.size) {
      const tracked = d.tracked?.();
      if (!tracked || tracked === 'failed' || !d.boardFor) return unknown;
      const work = composeProjects(tracked.filter(p => active.has(p.conversationKey)), d.boardFor(req), undefined, {
        topics: roster.topics.filter(t => active.has(t.conversationKey) && !t.paused), partOf, couldNotCheck: [],
      });
      if (!work.complete) return unknown;
      for (const row of work.projects) for (const earlier of row.earlier ?? []) active.delete(earlier.key);
    }
    const projects = [];
    const couldNotCheck = source ? [] : ['the shared milestones'];
    let watched = 0, missing = 0;
    for (const key of active) {
      if (onlyKey !== undefined && key !== onlyKey) continue;
      const native = enrolled.has(key) && foldProjectMomentum(key, entries, now).nodes
        .filter((n) => n.status === 'active' || n.status === 'planned')
        .sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active') || Date.parse(a.target) - Date.parse(b.target))[0];
      const row = source?.[key];
      const shared = milestone(row, now);
      if (row !== undefined && !shared) couldNotCheck.push(key);
      if (!native && !shared) {
        if (!source || row !== undefined) projects.push({ key, source: 'unreadable' });
        else {
          projects.push({ key, source: 'missing' });
          missing++;
        }
        continue;
      }
      watched++;
      const review = record(row) ? row.reviewedAt : null;
      const reviewedAt = typeof review === 'string' && /^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(review)
        ? Date.parse(review) : review;
      const at = native ? latestFreshness(entries, key)?.at
        : typeof reviewedAt === 'number' && Number.isSafeInteger(reviewedAt) && reviewedAt > 0 && reviewedAt <= now ? reviewedAt : null;
      const observation = { measurement: onlyKey === undefined ? reading(d, key) : undefined, lastAssessmentAt: typeof at === 'number' ? at : null };
      // Keep a native node's free text in its existing owner view. A shared date never labels a native node.
      projects.push(native ? {
        key, source: 'native', ...observation,
        step: { nodeId: native.nodeId, due: native.target, timing: timing(native.target, now) },
        ...(shared?.goal ? { goal: shared.goal, goalOrigin: shared.goalOrigin } : {}),
      } : { key, source: 'shared', ...observation, ...shared });
    }
    return { couldNotCheck, projects, watched, missing: source ? missing : null };
  } catch { return unknown; } // @silent-fallback-ok: failed registry or pause checks give no keys and no counts
}
