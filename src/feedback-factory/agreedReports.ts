/**
 * The only report words a model may see: those whose owner approved exactly this text for reading by an AI, for exactly
 * the use our own question names. A yes to any other sentence counts as no.
 *
 * They come from the locked folder of approved texts and are read anew at every run, so a text taken back is gone from
 * the next one. What the store of received reports holds under the same number is never used, nor is a sender's name.
 */
import { createHash } from 'node:crypto';
import { ReportTextInbox } from '../threadline/ReportTextInbox.js';
import { REPORT_TEXT_USE } from '../threadline/ReportTextQuestion.js';
import type { Cluster, FeedbackItem } from './processor/types.js';

export type AgreedTexts = ReadonlyMap<string, { title: string; text: string }>;

export function readAgreedTexts(stateDir: string): AgreedTexts {
  const texts = new Map<string, { title: string; text: string }>();
  const twice = new Set<string>();
  for (const t of new ReportTextInbox(stateDir).kept(Infinity).texts) {
    if (texts.has(t.reportId)) twice.add(t.reportId);
    if (t.aiMayRead && t.use === REPORT_TEXT_USE) texts.set(t.reportId, { title: t.title, text: t.text });
    else twice.add(t.reportId);
  }
  // Two senders used one number: which of them a received report belongs to is unknown.
  for (const id of twice) texts.delete(id);
  return texts;
}

/** What a model is told instead of a group's number: that number is made of the first report's heading, agreed or not. */
export const neutralName = (clusterId: string): string => `g-${createHash('sha256').update(clusterId).digest('hex').slice(0, 16)}`;

/** The way back, for the groups a model was shown. Any other answer stays as it is and fails the caller's own check. */
export function realNumber(clusterIds: Iterable<string>): (name: string) => string {
  const known = new Map([...clusterIds].map((id) => [neutralName(id), id]));
  return (name) => known.get(name) ?? name;
}

export interface AgreedView { clusters: Cluster[]; reports: Map<string, FeedbackItem[]> }

/** The groups with at least one agreed report, in the words of those reports alone. Counts and times stay the group's own. */
export function agreedView(clusters: readonly Cluster[], byCluster: ReadonlyMap<string, FeedbackItem[]>, texts: AgreedTexts): AgreedView {
  const view: AgreedView = { clusters: [], reports: new Map() };
  if (texts.size === 0) return view;
  for (const cluster of clusters) {
    const reports = (byCluster.get(cluster.clusterId) ?? []).flatMap((r) => {
      const agreed = texts.get(r.feedbackId);
      return agreed ? [{ feedbackId: r.feedbackId, type: r.type, receivedAt: r.receivedAt, title: agreed.title, description: agreed.text }] : [];
    });
    if (reports.length === 0) continue;
    view.reports.set(cluster.clusterId, reports);
    view.clusters.push({
      clusterId: cluster.clusterId, title: reports[0].title, description: '', type: cluster.type, status: cluster.status,
      reportCount: cluster.reportCount, recurrenceCount: cluster.recurrenceCount, createdAt: cluster.createdAt, updatedAt: cluster.updatedAt,
    });
  }
  return view;
}
