/**
 * Project Momentum replay harness (docs/specs/project-momentum-registry-additions.md §10).
 *
 * Each case is a fixture with its expected records and actions written BEFORE the run. The harness gives the
 * services a shared in-memory replicated store (records become union entries with HLCs), a fake clock and scripted
 * edges (the judge's model, source readers, the Chief of Staff claim, the Work Board), then plays the case's steps
 * and logs every record written and every action taken. A case passes when every expectation matches the log.
 * The log (JSONL) is what two independent model readings are given afterwards.
 */
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';

export interface ReplayStep { at: number; do: string; args?: Record<string, unknown> }
export interface ReplayExpect { kind: 'record' | 'action' | 'no-record' | 'no-action'; type: string; match?: Record<string, unknown>; count?: number }
export interface ReplayCase { id: string; title: string; setup: Array<{ type: string; writerRole: string; conversationKey: string; body: Record<string, unknown> }>; steps: ReplayStep[]; expect: ReplayExpect[] }
export interface ReplayLogLine { caseId: string; at: number; kind: 'record' | 'action'; type: string; body: Record<string, unknown> }

export class ReplayStore {
  readonly entries: MomentumUnionEntry[] = [];
  private seq = 0;
  constructor(private readonly clock: () => number, private readonly log: (l: Omit<ReplayLogLine, 'caseId'>) => void) {}
  write(type: string, writerRole: string, conversationKey: string, keyParts: string[], body: Record<string, unknown>): { outcome: string } {
    this.entries.push({ origin: 'replay', data: { recordType: type, writerRole, conversationKey, recordKey: `${type}:${keyParts.join('/')}`, op: 'put', hlc: { physical: this.clock(), logical: ++this.seq, node: 'replay' }, body } });
    this.log({ at: this.clock(), kind: 'record', type, body: { conversationKey, ...body } });
    return { outcome: 'emitted' };
  }
  union() { return { complete: true, entries: this.entries }; }
}

/** Does the log satisfy one expectation? Matching is a subset check on the logged body. */
export function satisfies(log: ReadonlyArray<ReplayLogLine>, e: ReplayExpect): boolean {
  const sub = (o: Record<string, unknown>, m: Record<string, unknown> = {}) => Object.entries(m).every(([k, v]) => JSON.stringify(o[k]) === JSON.stringify(v));
  const hits = log.filter((l) => (e.kind === 'record' || e.kind === 'no-record' ? l.kind === 'record' : l.kind === 'action') && l.type === e.type && sub(l.body, e.match));
  if (e.kind === 'no-record' || e.kind === 'no-action') return hits.length === 0;
  return e.count === undefined ? hits.length > 0 : hits.length === e.count;
}
