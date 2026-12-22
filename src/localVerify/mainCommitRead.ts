/** One observation owns the initial main metadata read. No proof or policy lives here. */
export interface MainCommitObservation {
  lateChild?: true;
  current(): boolean;
  report(category: ReadCategory, attempt: number, elapsedMs: number): void;
}
type ReadCategory = 'transport' | 'gateway' | 'unavailable' | 'timeout' | 'cli' | 'empty' | 'malformed' | 'budget' | 'recovered';
const READ_MS = 30_000;
const RETRY_MS = 2_000;

function classify(error: unknown): ReadCategory {
  const e = error as { code?: unknown; killed?: unknown; signal?: unknown; stderr?: unknown };
  if (e?.killed) return 'timeout';
  if (e?.code !== 1 || e.signal || typeof e.stderr !== 'string') return 'cli';
  // Only a single canonical CLI diagnostic qualifies. Never return or log the text.
  if (/^gh: (?:Bad Gateway \(HTTP 502\)|Service Unavailable \(HTTP 503\)|Gateway Timeout \(HTTP 504\))\r?\n?$/.test(e.stderr)) return 'gateway';
  if (/^(?:Get|GET) "https:\/\/api\.github\.com\/repos\/[\w.-]+\/[\w.-]+\/commits\/[a-f0-9]{40}": (?:net\/http: TLS handshake timeout|read tcp [0-9.:]+->[0-9.:]+: read: connection reset by peer)\r?\n?$/.test(e.stderr)) return 'transport';
  return 'cli';
}

export async function readMainCommit(
  sha: string, observation: MainCommitObservation,
  read: (timeout: number) => Promise<string | null>, now = () => performance.now(),
): Promise<string | null> {
  const start = now();
  const elapsed = () => Math.ceil(now() - start);
  // Only a late child gets four 30-second slots. Space fast failures without extending the deadline.
  const late = observation.lateChild;
  const budget = late ? 120_000 : READ_MS;
  for (let attempt = 1; attempt <= (late ? 4 : 2); attempt++) {
    if (late && attempt > 1) {
      if (!observation.current()) return null;
      const delay = (attempt - 1) * READ_MS - elapsed();
      if (delay > 0) await new Promise<void>(resolve => setTimeout(resolve, delay));
    }
    if (!observation.current()) return null;
    const report = (category: ReadCategory) => observation.report(category, attempt, elapsed());
    const began = elapsed();
    const remaining = budget - began;
    if (remaining <= 0) { report('budget'); return null; }
    const timeout = Math.min(remaining, late || attempt === 1 ? READ_MS : RETRY_MS);
    let out: string | null;
    try {
      out = await read(timeout);
    } catch (error) { /* @silent-fallback-ok — The audit records the category without exposing command output. */
      const category = classify(error);
      report(category);
      if (category === 'gateway' || category === 'transport' || (late && category === 'timeout')) continue;
      return null;
    }
    if (!observation.current()) return null;
    if (elapsed() >= began + timeout) { report('budget'); return null; }
    if (!out) { report(out === null ? 'unavailable' : 'empty'); return null; }
    try {
      const row = JSON.parse(out);
      const oid = (id: unknown) => typeof id === 'string' && /^[a-f0-9]{40}$/.test(id);
      if (row?.sha !== sha || !oid(row.tree) || typeof row.subject !== 'string'
        || !Array.isArray(row.parents) || !row.parents.every(oid)) {
        report('malformed'); return null;
      }
    } catch { /* @silent-fallback-ok — The audit records malformed input and ordinary verification remains required. */ report('malformed'); return null; }
    if (attempt > 1) report('recovered');
    return out;
  }
  return null;
}
