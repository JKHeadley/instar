/** Invented permissions for tests: the words come from the test itself, never from a real report. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Cluster, FeedbackItem } from '../../src/feedback-factory/processor/types.js';
import type { AgreedTexts } from '../../src/feedback-factory/agreedReports.js';
import { clusterItems } from '../../src/feedback-factory/processor/cluster.js';
import { ReportTextInbox } from '../../src/threadline/ReportTextInbox.js';
import { REPORT_TEXT_USE } from '../../src/threadline/ReportTextQuestion.js';
import { REPORT_TEXT_OP, approvalDigest } from '../../src/threadline/reportTextWire.js';

/** Every group gets one report, and its owner agreed to it. */
export function everyGroupAgreed(processing: { activeClusters(): Cluster[]; feedbackByCluster(): Map<string, FeedbackItem[]> }): () => AgreedTexts {
  const clusters = processing.activeClusters.bind(processing);
  const reports = () => clusters().map((c) => ({ feedbackId: `fb-${c.clusterId}`, title: String(c.title ?? ''), description: 'invented', type: 'bug', clusterId: c.clusterId }));
  processing.feedbackByCluster = () => new Map(reports().map((r) => [r.clusterId, [r]]));
  return () => new Map(reports().map((r) => [r.feedbackId, { title: r.title, text: r.description }]));
}

/** Puts an approved text into the locked folder, the way it arrives from its sender. */
export function keepAgreedText(stateDir: string, reportId: string, title: string, text: string, opts: { from?: string; aiMayRead?: boolean; use?: string } = {}): string {
  const report = { title, text, use: opts.use ?? REPORT_TEXT_USE, aiMayRead: opts.aiMayRead ?? true };
  const digest = approvalDigest(report);
  const receipt = new ReportTextInbox(stateDir).take(opts.from ?? 'a'.repeat(32), REPORT_TEXT_OP,
    { reportId, digest, ...report, type: 'bug', instarVersion: '1.0.0', expiresAt: new Date(Date.now() + 3_600_000).toISOString() });
  if (receipt?.state !== 'kept') throw new Error(`the text was not kept: ${receipt?.reason}`);
  return digest;
}

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
/** A report number in the real form, the same for the same name. */
export const reportNumber = (name: string) => `fb-${hash(name).slice(0, 8)}-${hash(name).slice(8, 11)}`;

/** The name of an agreed text's entry in the store. Written out here, so that these fixtures also run on code without such entries. */
const entryOf = (from: string, reportId: string, digest: string) => `agreed_${hash(JSON.stringify([from, reportId, digest])).slice(0, 24)}`;

/** For a server on its real folders: every report of its store is agreed, and a group without one gets one. Safe to call again. */
export function agreeToStore(stateDir: string): void {
  const dir = path.join(stateDir, 'state', 'feedback-factory', 'store');
  const rows = (name: string): Array<Record<string, unknown>> => {
    const file = path.join(dir, name);
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>) : [];
  };
  const inbox = new ReportTextInbox(stateDir);
  const stored = new Map(rows('feedback.jsonl').map((r) => [String(r.feedbackId), r]));
  const agreed = new Set([...stored.values()].filter((r) => String(r.feedbackId).startsWith('agreed_')).map((r) => r.clusterId));
  // The entry of the agreed text stands in the given group instead of one of its own.
  const row = (feedbackId: string, title: string, clusterId: unknown, receivedAt: unknown): void => fs.appendFileSync(path.join(dir, 'feedback.jsonl'),
    `${JSON.stringify({ feedbackId, title, description: 'invented', type: 'bug', status: 'processing', clusterId, receivedAt: receivedAt ?? '2026-09-01T00:00:00Z' })}\n`);
  const agree = (id: string, title: string, text: string, clusterId: unknown, receivedAt: unknown): void => {
    const from = hash(id).slice(0, 32);
    const kept = inbox.read(from, id);
    const digest = kept && kept !== 'unreadable' ? kept.digest : keepAgreedText(stateDir, id, title, text, { from });
    const entry = entryOf(from, id, digest);
    if (stored.has(entry)) return;
    agreed.add(clusterId);
    row(entry, 'agreed', clusterId, receivedAt);
  };
  const reports = [...stored.values()].filter((r) => !String(r.feedbackId).startsWith('agreed_')) as FeedbackItem[];
  const groups = [...new Map(rows('clusters.jsonl').map((r) => [String(r.clusterId), r])).values()] as Cluster[];
  const waiting = reports.filter((r) => !r.clusterId).sort((a, b) => String(a.receivedAt ?? '').localeCompare(String(b.receivedAt ?? '')));
  const coming = new Map(clusterItems(waiting, groups.filter((c) => c.status !== 'resolved')).map((r) => [r.feedbackId, r.clusterId]));
  for (const r of reports) agree(r.feedbackId, r.title, r.description, r.clusterId ?? coming.get(r.feedbackId), r.receivedAt);
  for (const c of groups) {
    if (agreed.has(c.clusterId)) continue;
    row(reportNumber(c.clusterId), c.title, c.clusterId, c.createdAt);
    agree(reportNumber(c.clusterId), c.title, 'invented', c.clusterId, c.createdAt);
  }
}

/** From the name a model sees back to the group's number. Written out here, so that these fixtures also run on code without the names. */
export function shownAs(ids: Iterable<string>): (name: string) => string {
  const known = new Map([...ids].map((id) => [`g-${hash(id).slice(0, 16)}`, id]));
  return (name) => known.get(name) ?? name;
}

/** The groups in a readiness prompt under their real numbers, for a fake model that answers by number. `where` is the numbers, or the store that holds them. */
export function candidatesShown(prompt: string, where: string | string[]): Array<{ clusterId: string }> {
  const ids = typeof where === 'string'
    ? fs.readFileSync(path.join(where, 'clusters.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => String((JSON.parse(l) as { clusterId: string }).clusterId)) : where;
  const real = shownAs(ids);
  return (JSON.parse(prompt.slice(prompt.indexOf('Candidates: ') + 12)) as Array<{ clusterId: string }>).map((c) => ({ ...c, clusterId: real(c.clusterId) }));
}
