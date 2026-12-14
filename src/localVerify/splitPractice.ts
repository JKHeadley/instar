/**
 * An explicitly booked comparison. No status writer, ordinary journal, lease
 * mutation, trust store, merge client or production completion callback here.
 * Both host adapters run in the trusted supervisors, never in Vitest.
 */
import fs from 'node:fs';
import path from 'node:path';
import { verifyMachineSignature, type MachineKeyLookup, type MachineSignature, type MachineSigner } from '../core/machineSignatureVerify.js';
import { requestDigest } from './peerResultSignature.js';
import { LANES, computeInventory } from './inventory.js';
import { decideIsolationRerun, evaluateRun, type LaneRunInput } from './laneReport.js';
import { LOCAL_VERIFY_LIMITS } from './policy.js';
import { assertSplitManifest, joinSplitEvidence, type SplitAssignment, type SplitGrant, type SplitReport, type SplitRetry } from './splitEvidence.js';

export const SPLIT_REVIEW_PAIRS = 30;
export interface SplitPins {
  repo: string; pr: number; head: string; base: string; tree: string;
  verifier: string; policy: string; node: string; environment: string;
  attempt: string; generation: number; epoch: number; expires: number;
  // Coordinator first. Each reservation is independently held and observed.
  hosts: readonly [Reservation, Reservation];
}
export interface Reservation { host: string; generation: number; keyHash: string }
export interface SplitPlan {
  pins: SplitPins;
  assignments: readonly SplitAssignment[];
  inventory: string;
}
export interface Capture {
  reports: SplitReport[];
  dirty: boolean;
  runnerErrors: number;
  setupDigest: string;
}
type Domain = 'assignment' | 'original' | 'grant' | 'retry' | 'terminal';
export interface Envelope<T> { body: T; signature: MachineSignature }
export interface Original extends Capture { host: string }
export interface Grant extends SplitGrant {
  original: string; cost: number;
}
export interface RetryCapture extends Capture { grant: string }
export type RetryRule = 'deny' | 'isolation' | 'import-related';
/** Derived from a separate ordinary run on the same tree, never from the proposed answers. */
export interface Comparison {
  originalDigest: string; retryDigest: string; outcome: 'success' | 'failure';
  checks: Checks;
}
export interface Checks {
  dirty: boolean; skipsAdded: boolean; testsRemoved: boolean;
  switchedOff: boolean; otherGateFailure: boolean;
}
export interface PracticeResult {
  mode: 'practice'; crediting: false; comparison: 'agree' | 'disagree';
  observed: Comparison; attempt: string; tree: string; generation: number;
}
export function requirePractice(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new Error('split-practice: ' + reason);
}
const digest = requestDigest;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
function validate(p: SplitPins, now: number) {
  requirePractice(positive(p.pr) && positive(p.generation) && positive(p.epoch)
    && positive(p.expires) && p.expires > now && Number.isSafeInteger(now), 'stale pins');
  requirePractice([p.base, p.head, p.tree].every(x => typeof x === 'string' && /^[0-9a-f]{40}$/.test(x))
    && [p.repo, p.attempt, p.verifier, p.node, p.policy, p.environment].every(x => typeof x === 'string' && x.trim()), 'pins');
  requirePractice(p.hosts.length === 2 && p.hosts[0].host !== p.hosts[1].host
    && p.hosts[0].keyHash !== p.hosts[1].keyHash
    && p.hosts.every(x => x.host && x.keyHash && positive(x.generation)), 'reservations');
}

function payload(domain: Domain, plan: SplitPlan, data: unknown) {
  return 'instar-local-verify-split-practice-v1/' + domain + '\n' + digest({ plan, data });
}

/** Exclusive records are never recycled. A torn record consumes its slot and
 * requires a new generation. The parent is a private, supervisor-only directory. */
export class PracticeJournal {
  private readonly root: string;
  constructor(stateDir: string) {
    this.root = path.join(stateDir, 'split-practice');
    fs.mkdirSync(this.root, { mode: 0o700, recursive: true });
    const stat = fs.lstatSync(this.root);
    requirePractice(stat.isDirectory() && stat.uid === process.getuid?.() && (stat.mode & 0o077) === 0, 'private directory');
  }
  // Never infer an agreement from a closed file alone. Only a verified
  // terminal signature can establish a comparison.
  interrupted(p: SplitPins): boolean {
    const key = [...scope(p), 'coordinator'];
    const exists = (name: string) => {
      try {
        const stat = fs.lstatSync(path.join(this.root, digest([...key, name]) + '.json'));
        requirePractice(stat.isFile() && !stat.isSymbolicLink(), 'journal identity');
        return stat.size > 0 || name === 'start';
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false;
        throw e;
      }
    };
    return exists('start') && !exists('closed');
  }
  read(key: unknown): unknown {
    const file = path.join(this.root, digest(key) + '.json');
    let fd: number;
    try { fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw error;
    }
    try {
      const stat = fs.fstatSync(fd);
      requirePractice(stat.isFile() && stat.uid === process.getuid?.() && (stat.mode & 0o077) === 0, 'private record');
      return JSON.parse(fs.readFileSync(fd, 'utf8'));
    } finally { fs.closeSync(fd); }
  }
  write<T>(key: unknown, value: T): T {
    const file = path.join(this.root, digest(key) + '.json');
    const data = JSON.stringify(value);
    const fd = fs.openSync(file, 'wx+', 0o600);
    try {
      fs.writeFileSync(fd, data);
      fs.fsyncSync(fd);
      const dir = fs.openSync(this.root, 'r');
      try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
      const bytes = Buffer.alloc(Buffer.byteLength(data));
      requirePractice(fs.readSync(fd, bytes, 0, bytes.length, 0) === bytes.length && bytes.toString() === data, 'journal mismatch');
      return JSON.parse(bytes.toString());
    } finally { fs.closeSync(fd); }
  }
}

/** Live observations come from private booking and checkout state, never a
 * child-supplied list, an incoming JSON plan or a cached lease read. */
export interface PracticeBoundary {
  now(): number;
  current(): SplitPins | null;
  treePaths(): readonly string[];
  assignments(): readonly SplitAssignment[];
  signer: MachineSigner;
  lookup: MachineKeyLookup;
  journal: PracticeJournal;
}
export function derivePlan(b: PracticeBoundary): SplitPlan {
  const pins = b.current();
  requirePractice(pins, 'no live reservation');
  validate(pins, b.now());
  const inventory = computeInventory(b.treePaths());
  const assignments = b.assignments();
  assertSplitManifest(inventory, assignments);
  requirePractice(assignments.every(a => pins.hosts.some(h => h.host === a.host)), 'unreserved host');
  return clone({ pins, assignments, inventory: digest(inventory.byLane) });
}
function active(b: PracticeBoundary, plan: SplitPlan) {
  const fresh = b.current();
  requirePractice(fresh && digest(fresh) === digest(plan.pins), 'superseded');
  validate(fresh, b.now());
}
function verify<T>(b: PracticeBoundary, plan: SplitPlan, domain: Domain, who: string, value: Envelope<T>): T {
  active(b, plan);
  const reserved = plan.pins.hosts.find(h => h.host === who);
  requirePractice(reserved && value.signature.machineId === who && value.signature.signerKeyHash === reserved.keyHash
    && verifyMachineSignature(b.lookup, value.signature, payload(domain, plan, value.body), b.now()) === 'ok', 'signature');
  return value.body;
}
function seal<T>(b: PracticeBoundary, plan: SplitPlan, domain: Domain, who: string, data: T): Envelope<T> {
  active(b, plan);
  const body = clone(data);
  const result = { body, signature: b.signer.sign(payload(domain, plan, body)) };
  verify(b, plan, domain, who, result);
  return result;
}
function captureValid(c: Capture) {
  requirePractice(c.dirty === false && c.runnerErrors === 0 && typeof c.setupDigest === 'string'
    && /^[a-f0-9]{64}$/.test(c.setupDigest), 'runner or checkout');
}
const scope = (p: SplitPins) => [p.repo, p.pr, p.head, p.base, p.generation];

/** Run a booked host's own files. The child only sees its local file list.
 * No signing or journal capability is passed to runOriginal/runRetry. */
export interface HostRunner {
  runOriginal(files: readonly SplitAssignment[]): Promise<Capture>;
  runRetry(grant: Grant): Promise<Capture>;
}
export function practiceHost(b: PracticeBoundary, runner: HostRunner) {
  const plan = derivePlan(b);
  const [lead] = plan.pins.hosts;
  const host = b.signer.machineId();
  const files = plan.assignments.filter(a => a.host === host);
  requirePractice(files.length, 'not assigned');
  const key = [...scope(plan.pins), 'host', host];
  let original: Envelope<Original> | undefined;
  return {
    host,
    async original(request: Envelope<SplitPlan>) {
      requirePractice(digest(verify(b, plan, 'assignment', lead.host, request)) === digest(plan), 'assignment mismatch');
      b.journal.write([...key, 'start'], request);
      active(b, plan);
      const capture = await runner.runOriginal(clone(files));
      const signed = seal(b, plan, 'original', host, { ...capture, host });
      original = b.journal.write([...key, 'original'], signed);
      return clone(original);
    },
    async retry(request: Envelope<Grant>) {
      const grant = clone(verify(b, plan, 'grant', lead.host, request));
      requirePractice(original && grant.host === host && grant.original === digest(original)
        && files.some(a => a.lane === grant.lane && a.files.includes(grant.file)), 'grant mismatch');
      b.journal.write([...key, 'consumed', grant.id], request);
      active(b, plan);
      const capture = await runner.runRetry(clone(grant));
      const signed = seal(b, plan, 'retry', host, { ...capture, grant: digest(request) });
      return b.journal.write([...key, 'retry', grant.id], signed);
    },
  };
}

type Host = ReturnType<typeof practiceHost>;
export interface ComparisonInputs {
  hosts: readonly [Host, Host];
  // From the trusted ordinary dependency and flake classifier. Missing history denies.
  retryRule(file: string, failed: readonly string[]): RetryRule;
  checks(): Checks;
  reference(): { pins: Pick<SplitPins, 'repo' | 'pr' | 'head' | 'base' | 'tree' | 'verifier' | 'policy' | 'node' | 'environment'>; comparison: Comparison };
}
function comparisonPins(p: SplitPins) {
  const { repo, pr, head, base, tree, verifier, policy, node, environment } = p;
  return { repo, pr, head, base, tree, verifier, policy, node, environment };
}
function checksValid(checks: Checks) {
  requirePractice([checks.dirty, checks.skipsAdded, checks.testsRemoved, checks.switchedOff,
    checks.otherGateFailure].every(x => typeof x === 'boolean'), 'unknown gate');
}

/** Only the comparable facts survive. Machine, duration, arrival order and
 * raw assertion messages are intentionally absent from the fingerprint. */
export function originalFingerprint(lanes: readonly LaneRunInput[]): string {
  return digest(LANES.map(({name}) => {
    const lane = lanes.find(l => l.lane === name);
    requirePractice(lane?.report, 'no report');
    return [name, [...lane.report.files].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0).map(([file,c]) => {
      requirePractice(c.outcomeDigest, 'missing test identity digest');
      return [file, c.outcomeDigest, c.passed, c.failed, c.skipped, c.todo];
    })];
  }));
}

export function retryFingerprint(grants: readonly SplitGrant[]) {
  return digest(grants.map(g => [g.lane, g.file, g.reason, g.pass, [...g.failedTests].sort()]));
}

function allocate(plan: SplitPlan, lanes: LaneRunInput[], packets: Envelope<Original>[], rule: ComparisonInputs['retryRule']) {
  let budget: number = LOCAL_VERIFY_LIMITS.isolationRerunBudget;
  const grants: Grant[] = [];
  for (const { name } of LANES) {
    const report = lanes.find(l => l.lane === name)?.report;
    requirePractice(report, 'missing lane');
    const sorted = new Map([...report.files].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0));
    const ineligible = new Set<string>();
    const importRelated = new Set<string>();
    for (const [file, c] of sorted) {
      if (!c.failed) continue;
      const names = c.failedTests?.map(t => t.name).sort() ?? [];
      const eligible = names.length === c.failed && !c.fileLevelFailure && !c.duplicateFailedName && !c.nonAssertionFailure;
      const reason = eligible ? rule(file, [...names]) : 'deny';
      if (reason === 'import-related') importRelated.add(file);
      else if (reason !== 'isolation') ineligible.add(file);
    }
    const decision = decideIsolationRerun({ report: { files: sorted }, laneFiles: [...sorted.keys()],
      maxFiles: LOCAL_VERIFY_LIMITS.isolationRerunMaxFiles, budgetLeft: budget,
      unhandledErrors: 0, ineligible, importRelated });
    if (decision.reason !== 'eligible') continue;
    for (const file of decision.rerun) {
      const owner = plan.assignments.find(a => a.lane === name && a.files.includes(file))!;
      const original = digest(packets.find(p => p.body.host === owner.host)!);
      const failedTests = sorted.get(file)!.failedTests!.map(t => t.name).sort();
      const triple = decision.threePass.includes(file);
      budget--;
      for (let pass = 1; pass <= (triple ? LOCAL_VERIFY_LIMITS.isolationRerunImportRelatedPasses : 1); pass++) {
        grants.push({ id: digest([original, file, pass]), original, file, lane: name, host: owner.host,
          reason: triple ? 'import-related' : 'isolation', pass, cost: pass === 1 ? 1 : 0, failedTests });
      }
    }
  }
  return grants;
}

/** A comparison has just one writer for the entire generation. Neither
 * starting anew nor replaying after a crash reopens that generation. */
export async function comparePractice(b: PracticeBoundary, input: ComparisonInputs): Promise<Envelope<PracticeResult>> {
  const plan = derivePlan(b);
  const { pins } = plan;
  const [lead] = pins.hosts;
  const key = [...scope(pins), 'coordinator'];
  const assignment = seal(b, plan, 'assignment', lead.host, plan);
  requirePractice(input.hosts.length === 2 && input.hosts.every((h,i) => h.host === pins.hosts[i].host), 'wrong machines');
  b.journal.write([...key, 'start'], assignment);
  let exclusion = 'incomplete-evidence';
  try {
    // Save each response as soon as it arrives, including failures. Do not
    // grant a retry until both complete reports are sealed and validated.
    const responses = await Promise.allSettled(input.hosts.map(async host => {
      const packet = clone(await host.original(clone(assignment)));
      const body = verify(b, plan, 'original', host.host, packet);
      requirePractice(body.host === host.host && body.reports.every(r => r.host === host.host), 'misplaced report');
      return b.journal.write([...key, 'original', host.host], packet);
    }));
    const packets = responses.map(response => {
      if (response.status === 'rejected') throw response.reason;
      return response.value;
    });
    const originals = packets.flatMap(p => {
      const body = verify(b, plan, 'original', p.body.host, p);
      captureValid(body);
      return body.reports;
    });
    const inventory = computeInventory(b.treePaths());
    requirePractice(digest(inventory.byLane) === plan.inventory, 'inventory changed');
    if (originals.some(r => r.signal !== null)) exclusion = 'signal';
    else if (originals.some(r => r.unhandledErrors !== 0)) exclusion = 'unhandled-or-unknown';
    const lanes = joinSplitEvidence(inventory, plan.assignments, originals);
    const originalDigest = originalFingerprint(lanes);
    const allocated = allocate(plan, lanes, packets, input.retryRule);
    const requests = b.journal.write([...key, 'budget'], allocated.map(g => seal(b, plan, 'grant', lead.host, g)));
    const replies: Envelope<RetryCapture>[] = [];
    for (const request of requests) {
      const grant = verify(b, plan, 'grant', lead.host, request);
      const host = input.hosts.find(h => h.host === grant.host)!;
      const answer = clone(await host.retry(clone(request)));
      verify(b, plan, 'retry', host.host, answer);
      replies.push(b.journal.write([...key, 'retry', grant.id], answer));
    }
    const retries: SplitRetry[] = replies.map((reply, i) => {
      const g = allocated[i];
      const capture = verify(b, plan, 'retry', g.host, reply);
      if (capture.reports.some(r => r.signal !== null)) exclusion = 'retry-signal';
      else if (capture.reports.some(r => r.unhandledErrors !== 0)) exclusion = 'retry-unhandled-or-unknown';
      captureValid(capture);
      requirePractice(capture.grant === digest(requests[i]) && capture.reports.length === 1
        && capture.setupDigest === packets.find(p => p.body.host === g.host)!.body.setupDigest, 'retry binding');
      return { ...capture.reports[0], grantId: g.id };
    });
    const final = retries.length ? joinSplitEvidence(inventory, plan.assignments, originals, allocated, retries) : lanes;
    const ev = evaluateRun(inventory, final);
    const checks = clone(input.checks());
    checksValid(checks);
    const observed: Comparison = { originalDigest, retryDigest: retryFingerprint(allocated), checks,
      outcome: Object.values(checks).some(Boolean) ? 'failure' : ev.outcome };
    const reference = clone(input.reference());
    requirePractice(digest(reference.pins) === digest(comparisonPins(pins)), 'different ordinary run');
    checksValid(reference.comparison.checks);
    verify(b, plan, 'assignment', lead.host, assignment);
    for (const packet of packets) verify(b, plan, 'original', packet.body.host, packet);
    for (const request of requests) verify(b, plan, 'grant', lead.host, request);
    for (const [i, reply] of replies.entries()) verify(b, plan, 'retry', allocated[i].host, reply);
    const result: PracticeResult = { mode: 'practice', crediting: false, observed,
      comparison: digest(observed) === digest(reference.comparison) ? 'agree' : 'disagree',
      attempt: pins.attempt, generation: pins.generation, tree: pins.tree };
    const receipt = seal(b, plan, 'terminal', lead.host, result);
    active(b, plan);
    return b.journal.write([...key, 'closed'], receipt);
  } catch (error) {
    b.journal.write([...key, 'closed'], { mode: 'practice', crediting: false, incomplete: true, exclusion });
    throw error;
  }
}

// The supervisor supplies the complete booking ledger in admission order,
// including interrupted attempts. Never scan for successful receipts only.
export interface ReviewBooking {
  plan: SplitPlan;
  reference: ReturnType<ComparisonInputs['reference']> | null;
}

export function summarizePractice(journal: PracticeJournal, bookings: readonly ReviewBooking[],
  lookup: MachineKeyLookup, now: number) {
  const exclusions = { interrupted: 0, 'missing-start': 0, 'incomplete-evidence': 0,
    signal: 0, 'unhandled-or-unknown': 0, 'retry-signal': 0, 'retry-unhandled-or-unknown': 0,
    'missing-reference': 0, 'invalid-receipt': 0, 'repeated-tree': 0 };
  const trees = new Set<string>();
  const generations = new Set<string>();
  let disagreements = 0;
  let agreements = 0;
  let series = '';
  for (const { plan, reference } of bookings) {
    const p = plan.pins;
    const key = [...scope(p), 'coordinator'];
    const group = digest([p.repo, p.policy, p.verifier, p.node, p.environment]);
    if (!series) series = group;
    requirePractice(series === group && !generations.has(digest(key)), 'mixed series or repeated booking');
    generations.add(digest(key));
    const leader = p.hosts[0];
    function valid(packet: Envelope<unknown>, domain: 'terminal' | 'assignment') {
      return packet.signature.machineId === leader.host && packet.signature.signerKeyHash === leader.keyHash
        && verifyMachineSignature(lookup, packet.signature, payload(domain, plan, packet.body), now) === 'ok';
    }
    try {
      const start = journal.read([...key, 'start']) as Envelope<SplitPlan> | undefined;
      if (start === undefined) { exclusions['missing-start']++; continue; }
      requirePractice(valid(start, 'assignment') && digest(start.body) === digest(plan), 'invalid assignment');
      if (journal.interrupted(p)) { exclusions.interrupted++; continue; }
      const closed = journal.read([...key, 'closed']) as Envelope<PracticeResult> | {
        incomplete: true; mode: string; crediting: boolean; exclusion: string;
      };
      if ('incomplete' in closed) {
        requirePractice(closed.incomplete === true && closed.mode === 'practice' && closed.crediting === false, 'invalid exclusion');
        switch (closed.exclusion) {
          case 'signal': case 'unhandled-or-unknown': case 'retry-signal':
          case 'retry-unhandled-or-unknown': case 'incomplete-evidence':
            exclusions[closed.exclusion]++;
            continue;
          default: throw new Error('unknown exclusion');
        }
      }
      requirePractice(valid(closed, 'terminal'), 'invalid terminal');
      const r = closed.body;
      requirePractice(r.mode === 'practice' && r.crediting === false && r.attempt === p.attempt
        && r.tree === p.tree && r.generation === p.generation, 'wrong attempt');
      if (r.comparison === 'disagree') { disagreements++; trees.clear(); continue; }
      requirePractice(r.comparison === 'agree', 'unknown comparison');
      if (!reference) { exclusions['missing-reference']++; continue; }
      requirePractice(digest(reference.pins) === digest(comparisonPins(p)), 'wrong reference');
      if (digest(r.observed) !== digest(reference.comparison)) { disagreements++; trees.clear(); continue; }
      if (trees.has(p.tree)) { exclusions['repeated-tree']++; continue; }
      trees.add(p.tree);
      agreements++;
    } catch {
      // @silent-fallback-ok — corrupt evidence is counted and breaks the series.
      exclusions['invalid-receipt']++;
      trees.clear();
    }
  }
  return { crediting: false, bookings: bookings.length, agreements, disagreements,
    consecutiveDistinctTrees: trees.size, exclusions };
}
