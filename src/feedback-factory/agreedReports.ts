/**
 * The only report words a model may see: those whose owner approved exactly this text for reading by an AI, for exactly
 * the use our own question names. A yes to any other sentence counts as no.
 *
 * They come from the locked folder of approved texts and are read anew at every run, so a text taken back is gone from
 * the next one. What the store of received reports holds is never used, nor is a sender's name.
 */
import { createHash } from 'node:crypto';
import { REPORT_TEXT_KEEP_MS, ReportTextInbox } from '../threadline/ReportTextInbox.js';
import { REPORT_TEXT_USE } from '../threadline/ReportTextQuestion.js';
import { AGREED_GROUP, type Cluster, type FeedbackItem } from './processor/types.js';

/** Each text under the name of its entry in the store of reports (`agreedEntry`), never under the report's number. */
export type AgreedTexts = ReadonlyMap<string, { title: string; text: string; type?: string; receivedAt?: string; reportId?: string }>;

/**
 * One sender, one report, one exact approval. A report from the old way never has such a name, so a yes cannot attach
 * its words to it, and another sender or a changed text gets another entry. It tells nothing about any of them.
 */
export const agreedEntry = (t: { from: string; reportId: string; digest: string }): string =>
  `agreed_${createHash('sha256').update(JSON.stringify([t.from, t.reportId, t.digest])).digest('hex').slice(0, 24)}`;

const KINDS = ['bug', 'feature', 'improvement', 'question', 'hallucination'];

export function readAgreedTexts(stateDir: string, now: () => number = Date.now): AgreedTexts {
  const kept = new ReportTextInbox(stateDir).kept(Infinity).texts;
  const held = new Map<string, number>();
  for (const t of kept) held.set(t.reportId, (held.get(t.reportId) ?? 0) + 1);
  // Two senders used one number: whose report it is stays unclear, so nobody reads either.
  // The folder is cleared once a day: a text whose time is over may still lie there, and is not read.
  return new Map(kept.filter((t) => t.aiMayRead && t.use === REPORT_TEXT_USE && held.get(t.reportId) === 1 && now() - Date.parse(t.receivedAt) < REPORT_TEXT_KEEP_MS)
    .map((t) => [agreedEntry(t), { title: t.title, text: t.text, type: KINDS.includes(t.type) ? t.type : 'other', receivedAt: t.receivedAt, reportId: t.reportId }]));
}

/** What the store of reports learns about an agreed text: that it came, when, its kind and its number. No word of it. */
export function agreedEntries(texts: AgreedTexts): FeedbackItem[] {
  return [...texts].filter(([id]) => id.startsWith('agreed_')).map(([id, t]) => ({
    feedbackId: id, title: `Report sent with its owner's yes (${id.slice(7, 15)})`, description: 'Its words are kept apart and are gone when the owner takes them back.',
    type: t.type ?? 'other', receivedAt: t.receivedAt, reportId: t.reportId, status: 'processing', clusterId: `${AGREED_GROUP}${id.slice(7)}`,
  }));
}

/** Whether a text that a run works with is no longer there: taken back, or its time is over. Asked again before every question to a model. */
export const takenBack = (used: AgreedTexts, now: AgreedTexts): boolean => [...used.keys()].some((id) => !now.has(id));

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
