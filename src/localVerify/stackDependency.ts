import { validOrdered } from './trainDispatch.js';
import { sendToDegradationReporter, sameTrainPlan, type TrainPlan } from './trainPrefix.js';
import { isValidPr, isValidSha } from './record.js';

export interface StackQueueAge {
  parentAttemptId?: string;
  firstQueuedAt: number;
  firstRefusedAt?: number;
  pausedMs?: number;
}

export function stackQueueAge(age: StackQueueAge): StackQueueAge {
  const { firstQueuedAt, firstRefusedAt, pausedMs } = age;
  for (const value of [firstQueuedAt, firstRefusedAt ?? 0, pausedMs ?? 0]) {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error('invalid train queue age');
  }
  return { firstQueuedAt, firstRefusedAt, pausedMs,
    ...(typeof age.parentAttemptId === 'string' ? { parentAttemptId: age.parentAttemptId } : {}) };
}

/** Ordinary stacks contain the parent commit. A predicted pair has separate published heads. */
export interface StackDependency {
  pr: number;
  headSha: string;
  basePr: number;
  baseHeadSha: string;
  independent?: true;
  rebuiltHeadSha?: string;
  train?: TrainPlan;
  queueAge?: StackQueueAge;
}

export function dependencyPin(x: unknown): StackDependency {
  const d = x as Partial<StackDependency> | null;
  if (!d || !isValidPr(d.pr) || !isValidPr(d.basePr) || d.pr === d.basePr
      || !isValidSha(d.headSha) || !isValidSha(d.baseHeadSha) || d.headSha === d.baseHeadSha) {
    throw new Error('invalid stack dependency');
  }
  const pair: StackDependency = { pr: d.pr, headSha: d.headSha, basePr: d.basePr, baseHeadSha: d.baseHeadSha };
  if (d.rebuiltHeadSha !== undefined) {
    if (!isValidSha(d.rebuiltHeadSha) || d.rebuiltHeadSha === d.headSha || d.rebuiltHeadSha === d.baseHeadSha)
      throw new Error('invalid stack rebuild proof');
    pair.rebuiltHeadSha = d.rebuiltHeadSha;
  }
  if (d.train !== undefined) {
    if (!validOrdered(d.train, d.basePr, d.baseHeadSha, d.pr, d.headSha, d.train?.mainSha))
      throw new Error('invalid independent child pin');
    return { ...pair, train: d.train, independent: true, ...(d.queueAge ? { queueAge: stackQueueAge(d.queueAge) } : {}) };
  }
  if (d.independent !== undefined || d.queueAge !== undefined) throw new Error('missing train for independent child');
  return pair;
}

export class StackDependencies {
  /** Same atomic snapshot as the stack intent. Never evict a pin to make room for an admission. */
  readonly pins = new Map<number, StackDependency>();
  /** Keep both source files byte-identical while dependency evidence needs repair. */
  readOnly = false;
  /** Legacy fallback rows contain no reliable parent identity. Never infer it from a new head. */
  readonly unknownParents = new Set<number>();
  unreadable = false;

  blocks(pr: number, headSha: string): boolean {
    return pr > 0 && (this.unreadable || this.unknownParents.has(pr) || (this.pins.has(pr) && this.pins.get(pr)?.rebuiltHeadSha !== headSha));
  }

  match(d: StackDependency): boolean {
    const pin = this.pins.get(d.pr);
    return !!pin && pin.headSha === d.headSha && pin.basePr === d.basePr && pin.baseHeadSha === d.baseHeadSha
      && (pin.train ? !!d.train && sameTrainPlan(pin.train, d.train) : !d.train);
  }

  bind(d: StackDependency & { parentAttemptId?: string }, entry?: StackQueueAge): void {
    this.pins.set(d.pr, dependencyPin(d.train && entry ? { ...d, queueAge: { ...stackQueueAge(entry), parentAttemptId: d.parentAttemptId } } : d));
  }

  restore(rows: unknown, intents: unknown[], unknownParents: unknown): void {
    if (!Array.isArray(unknownParents) || !unknownParents.every(isValidPr)) throw new Error('invalid unknown parents');
    for (const pr of unknownParents) this.unknownParents.add(pr);
    if (!Array.isArray(rows)) throw new Error('missing stack dependencies');
    for (const raw of rows) {
      const d = dependencyPin(raw);
      if (d.independent && raw.independent !== true) throw new Error('missing independent marker');
      if (this.pins.has(d.pr)) throw new Error('duplicate stack dependency');
      this.bind(d);
    }
    for (const i of intents) {
      if (!this.match(dependencyPin(i))) throw new Error('stack dependency mismatch');
    }
  }

  /** A direct admission and negative ancestry authorize exactly this immutable revision.
   * Keep the parent pin so a rollback to the old child is still held. */
  allowRebuilt(pin: StackDependency, head: string, persist: () => boolean): void {
    if (this.pins.get(pin.pr) !== pin || this.readOnly || !isValidSha(head)
      || head === pin.headSha || head === pin.baseHeadSha) return;
    this.pins.set(pin.pr, { ...pin, rebuiltHeadSha: head });
    if (!persist()) this.pins.set(pin.pr, pin);
  }

  /** Do not treat a push, closed PR, green parent run, equal tree or failed read as a merge. */
  async resolve(pr: number, head: string, main: string, explicitRebuild: boolean, seams: {
    onDegradation?: import('./trainPrefix.js').TrainDeps['onDegradation'];
    mergedPr?(pr: number, sha: string, headSha: string): Promise<boolean>;
    mergedPrOnMain?(pr: number, main: string, headSha: string): Promise<boolean>;
    isAncestor?(ancestor: string, descendant: string): Promise<boolean | null>;
  }, proveIndependent: (parent: string, child: string) => Promise<boolean>): Promise<'merged' | 'rebuilt' | 'independent' | 'blocked'> {
    const d = this.pins.get(pr);
    if (!d || this.unreadable || this.unknownParents.has(pr)) return 'blocked';
    // A prediction does not authorize ordinary pickup. Recheck the original pair independently.
    if (d.independent && d.headSha === head) {
      const independent = await proveIndependent(d.baseHeadSha, head).catch(() => {
        sendToDegradationReporter(seams.onDegradation, 'parent independence', 'keep the dependency on hold');
        return false;
      }); // @silent-fallback-ok: no proof, no pickup
      return independent === true && this.pins.get(pr) === d ? 'independent' : 'blocked';
    }
    // Only dependency clearance allows an ancestor. No verification credit is granted.
    const merged = await (seams.mergedPrOnMain
      ? seams.mergedPrOnMain(d.basePr, main, d.baseHeadSha)
      : seams.mergedPr?.(d.basePr, main, d.baseHeadSha))?.catch(() => false); // @silent-fallback-ok: unreadable proof keeps the pin
    if (this.pins.get(pr) !== d || this.unreadable || this.unknownParents.has(pr)) return 'blocked';
    if (merged === true) return 'merged';
    if (explicitRebuild && head !== d.headSha && head !== d.baseHeadSha
      && await proveIndependent(d.baseHeadSha, head).catch(() => {
        sendToDegradationReporter(seams.onDegradation, 'parent independence', 'keep the dependency on hold');
        return false;
      }) === true
      && this.pins.get(pr) === d) {
      return 'rebuilt';
    }
    return 'blocked';
  }
}

/** Restrict a damaged snapshot to its named children only if the complete inventory is readable.
 * A partial JSON parse, unsupported version or missing collection cannot bound the exposure. */
export function stackSnapshotChildren(raw: string): number[] | null {
  try {
    const o = JSON.parse(raw);
    if (o.v !== 2 && o.v !== 3) return null;
    const named = new Set<number>();
    const collections = o.v === 2 ? [o.intents, o.owed ?? []] : [o.intents, o.owed, o.dependencies];
    for (const rows of collections) {
      if (!Array.isArray(rows)) return null;
      for (const row of rows) {
        if (!isValidPr(row?.pr)) return null;
        named.add(row.pr);
      }
    }
    if (o.v === 3) {
      if (!Array.isArray(o.unknownParents) || !o.unknownParents.every(isValidPr)) return null;
      for (const pr of o.unknownParents) named.add(pr);
    }
    return named.size ? [...named] : null;
  } catch { return null; } // @silent-fallback-ok: caller signals an unscoped hold
}

/** Recover identity only. The admission audit is never proof of landing or independence. */
export function legacyStackParents(files: Iterable<string>, needed: Map<number, string>): Map<number, StackDependency> {
  const recovered = new Map<number, StackDependency>();
  const ambiguous = new Set<number>();
  for (const file of files) {
    for (const line of file.split('\n')) {
      if (!line.includes('stacked-start-admitted')) continue;
      const row = JSON.parse(line);
      if (row.event !== 'stacked-start-admitted' || !needed.has(row.pr) || needed.get(row.pr) !== row.headSha) continue;
      const pin = dependencyPin({ pr: row.pr, headSha: row.headSha, basePr: row.basePr, baseHeadSha: row.baseHeadSha });
      const prior = recovered.get(pin.pr);
      if (prior && (prior.basePr !== pin.basePr || prior.baseHeadSha !== pin.baseHeadSha)) ambiguous.add(pin.pr);
      recovered.set(pin.pr, pin);
    }
  }
  for (const pr of ambiguous) recovered.delete(pr);
  return recovered;
}
