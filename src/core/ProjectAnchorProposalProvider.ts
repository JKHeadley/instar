import { open } from 'node:fs/promises';
import {
  createProjectAnchorBatchReview,
  type ProjectAnchorBatchRow,
  type ProjectAnchorBatchSelection,
  type ProjectAnchorBatchSource,
} from './ProjectAnchorBatchReview.js';

export interface ProjectAnchorProposalCandidate {
  projectId: string;
  sources: readonly ProjectAnchorBatchSource[];
}

function objectRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isProjectId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(value);
}

function positiveId(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));
}

function isSource(value: unknown): value is ProjectAnchorBatchSource {
  return objectRecord(value) && Object.keys(value).length === 3 &&
    typeof value.conversationKey === 'string' && value.conversationKey.startsWith('telegram:') &&
    positiveId(value.conversationKey.slice('telegram:'.length)) && positiveId(value.messageId) &&
    typeof value.at === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value.at) &&
    Number.isFinite(Date.parse(value.at));
}

export function isProjectAnchorBatchSelection(value: unknown): value is ProjectAnchorBatchSelection {
  return objectRecord(value) && Object.keys(value).length === 3 &&
    isProjectId(value.projectId) && isSource(value.source) && typeof value.included === 'boolean';
}

/** Operator-managed manifest; request bodies never select the file or add candidates. */
export async function readProjectAnchorProposalManifest(filePath: string): Promise<ProjectAnchorProposalCandidate[] | null> {
  try {
    const file = await open(filePath, 'r');
    try {
      const limit = 128 * 1024;
      const data = Buffer.alloc(limit + 1);
      let count = 0;
      while (count < data.length) {
        const { bytesRead } = await file.read(data, count, data.length - count, count);
        if (bytesRead === 0) break;
        count += bytesRead;
      }
      if (count > limit) return null;
      const manifest: unknown = JSON.parse(data.subarray(0, count).toString('utf8'));
      if (!objectRecord(manifest) || manifest.version !== 1 || !Array.isArray(manifest.projects) ||
        manifest.projects.length > 12) return null;
      const candidates: ProjectAnchorProposalCandidate[] = [];
      const ids = new Set<string>();
      let sourceCount = 0;
      for (const project of manifest.projects) {
        if (!objectRecord(project) || Object.keys(project).length !== 2 || !isProjectId(project.projectId) ||
          ids.has(project.projectId) || !Array.isArray(project.sources) || project.sources.length > 10 ||
          !project.sources.every(isSource)) return null;
        sourceCount += project.sources.length;
        if (sourceCount > 12) return null;
        ids.add(project.projectId);
        candidates.push({ projectId: project.projectId, sources: project.sources });
      }
      return candidates;
    } finally {
      await file.close();
    }
  } catch {
    return null; // @silent-fallback-ok — the route reports the configured review as unavailable
  }
}

interface ProjectAnchorProposalProject {
  projectId: string;
  projectVersion: number;
  conversationKey: string;
  title: string;
}

function sameSource(left: ProjectAnchorBatchSource, right: ProjectAnchorBatchSource): boolean {
  return left.conversationKey === right.conversationKey &&
    left.messageId === right.messageId && left.at === right.at;
}

/** Reads proposals from trusted dependencies. The manifest only nominates source references. */
export function createProjectAnchorProposalProvider(deps: {
  readCandidates(): readonly ProjectAnchorProposalCandidate[];
  readProject(projectId: string): ProjectAnchorProposalProject | null;
  readVerifiedOwnerText(source: ProjectAnchorBatchSource): string | null;
}) {
  function resolveCandidates() {
    const proposals = new Map<string, ProjectAnchorBatchRow[]>();
    for (const { projectId, sources } of deps.readCandidates()) {
      if (proposals.has(projectId)) throw new Error('duplicate-project-in-anchor-review');
      const project = deps.readProject(projectId);
      const rows: ProjectAnchorBatchRow[] = [];
      proposals.set(projectId, rows);
      if (!project || project.projectId !== projectId) continue;
      for (const source of sources) {
        if (source.conversationKey !== project.conversationKey) continue;
        const purpose = deps.readVerifiedOwnerText(source);
        if (purpose?.trim()) rows.push({ ...project, source, purpose, included: true });
      }
    }
    return proposals;
  }

  return {
    initial() {
      const proposals = resolveCandidates();
      const rows = [...proposals.values()].flatMap(([first, ...rest]) =>
        first ? [{ ...first, alternatives: rest.map(({ purpose, source }) => ({ purpose, source })) }] : [],
      );
      return { ...createProjectAnchorBatchReview(rows), rows, unavailableProjectCount: proposals.size - rows.length };
    },

    refresh(selection: readonly ProjectAnchorBatchSelection[]) {
      const proposals = resolveCandidates();
      const rows = selection.map(({ projectId, source, included }) => {
        const match = proposals.get(projectId)?.find(row => sameSource(row.source, source));
        if (!match) throw new Error('project-anchor-source-unavailable');
        return { ...match, included };
      });
      return createProjectAnchorBatchReview(rows);
    },
  };
}
