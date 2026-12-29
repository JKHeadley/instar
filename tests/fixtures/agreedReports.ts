/** Invented permissions for tests: the words come from the test itself, never from a real report. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Cluster, FeedbackItem } from '../../src/feedback-factory/processor/types.js';
import type { AgreedTexts } from '../../src/feedback-factory/agreedReports.js';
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

/** For a server on its real folders: every report of its store is agreed, and a group without one gets one. Safe to call again. */
export function agreeToStore(stateDir: string): void {
  const dir = path.join(stateDir, 'state', 'feedback-factory', 'store');
  const rows = (name: string): Array<Record<string, unknown>> => {
    const file = path.join(dir, name);
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>) : [];
  };
  const inbox = new ReportTextInbox(stateDir);
  const keep = (id: string, title: string, text: string) => { if (!inbox.read(hash(id).slice(0, 32), id)) keepAgreedText(stateDir, id, title, text, { from: hash(id).slice(0, 32) }); };
  const reports = new Map(rows('feedback.jsonl').map((r) => [String(r.feedbackId), r]));
  for (const [id, r] of reports) keep(id, String(r.title), String(r.description));
  const inGroup = new Set([...reports.values()].map((r) => r.clusterId));
  for (const c of new Map(rows('clusters.jsonl').map((r) => [String(r.clusterId), r])).values()) {
    if (inGroup.has(c.clusterId)) continue;
    const id = reportNumber(String(c.clusterId));
    fs.appendFileSync(path.join(dir, 'feedback.jsonl'), `${JSON.stringify({ feedbackId: id, title: c.title, description: 'invented', type: 'bug', status: 'processing', clusterId: c.clusterId, receivedAt: c.createdAt ?? '2026-09-01T00:00:00Z' })}\n`);
    keep(id, String(c.title), 'invented');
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
