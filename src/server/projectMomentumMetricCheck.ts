/**
 * The check type `metric-reached`: its version gate and its reader, kept in one place because the Momentum runtime opens
 * the gate, the write route asks it, and the metrics service answers the reader.
 */
import type { SourceReading } from '../core/MomentumWaitCheck.js';
import type { StepMark } from '../core/MomentumCaptureService.js';
import { getProjectMetrics } from './projectMetricsWiring.js';

export interface MetricCheckNode { conversationKey: string; nodeId: string; spec: string }
/** `newestAt`: when the server last wrote a reading of this number; a couldn't-check is tried again once per newer one. */
export interface MetricCheckReader { read: (n: MetricCheckNode) => SourceReading; newestAt: (n: MetricCheckNode) => number | null }

let gate: (() => boolean) | null = null;
export function setMetricCheckGate(g: (() => boolean) | null): void { gate = g; }
/** Every pool machine knows the type. Closed until the runtime opened it, and whenever the pool can't be read. */
export function metricCheckGateOpen(): boolean { try { return gate?.() === true; } catch { return false; } } // @silent-fallback-ok: an unreadable pool closes the gate

// Use the same measured steps as the project's page, including the latest available peer view.
export function publicationOnly(key: string, nodeId: string, metrics = getProjectMetrics()): boolean | null {
  const project = metrics?.project(key);
  if (!project || (project.state !== 'ok' && project.state !== 'not-measured-yet')) return null;
  return !project.metrics.some(m => m.steps.some(step => step.nodeId === nodeId));
}

/**
 * The project's own numbers for Momentum's turn-end look: which step each one counts for, and the reader of their sources.
 * The look asks for the marks first and reads them right after, so the reader answers from that same answer.
 */
export function stepMarkSources(metrics = getProjectMetrics): { stepMarks: (key: string) => StepMark[]; read: (ref: string) => Promise<SourceReading> } {
  const asked = new Map<string, SourceReading>();
  return {
    stepMarks: (key) => (metrics()?.stepMarks(key) ?? []).map((m) => {
      asked.set(m.sourceId.slice('metric:'.length), { ok: true, state: 'measured', eventAt: m.at, fingerprint: `${m.better}:${m.best}` });
      return { nodeId: m.nodeId, sourceId: m.sourceId, fresh: m.fresh };
    }),
    read: async (ref) => asked.get(ref) ?? { ok: false, reason: 'metric-not-asked' },
  };
}

export const metricCheckReader: MetricCheckReader & { definition: (n: MetricCheckNode) => string | null } = {
  definition: n => getProjectMetrics()?.milestoneRule(n.conversationKey, n.nodeId, n.spec) ?? null,
  read: (n) => getProjectMetrics()?.milestone(n.conversationKey, n.nodeId, n.spec) ?? { ok: false, reason: 'metrics-not-running' },
  newestAt: (n) => getProjectMetrics()?.newestAt(n.conversationKey, n.spec) ?? null,
};
