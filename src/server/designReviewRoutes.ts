import os from 'node:os';
import { DESIGN_LANE_MODELS, resolveDesignModel } from '../core/designLane.js';
import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from '../core/frameworkFacts.js';
import fs from 'node:fs';
import path from 'node:path';
import { Router, type Request, type Response } from 'express';
import {
  readDesignReviewLedger,
  type DesignReviewRun,
} from '../core/designReviewLedger.js';
import {
  appendDesignReviewRun,
  designFingerprint,
  designTitle,
  parseRunReport,
  type DesignRunReport,
} from '../core/designReviewRecord.js';
import { ANTIGRAVITY_REVIEWER_MODELS } from '../core/crossModelReviewer.js';
import { KNOWN_MODEL_IDS } from '../core/ModelTierEscalation.js';
import { operatorError } from '../core/storageMachineName.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
const MAX_DOC_BYTES = 2 * 1024 * 1024;
export interface DesignReviewRouteDeps {
  stateDir: string;
  projectDir: string;
  accountHome: (id: string, framework: string) => string | undefined;
  machineId: () => string;
  /** The server's own record of a session: its working directory and pool account. */
  sessionRecord: (sessionId: string) => { framework?: string; cwd?: string; subscriptionAccountId?: string } | null;
}

const KNOWN_MODELS = new Set<string>([...ANTIGRAVITY_REVIEWER_MODELS, ...Object.values(KNOWN_MODEL_IDS).flat(), ...Object.values(DESIGN_LANE_MODELS).filter((m): m is string => !!m)]);
export const isKnownReviewModel = (m: string): boolean => KNOWN_MODELS.has(m);
function inside(child: string, root: string): boolean {
  const rel = path.relative(root, child);
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}

function realOrNull(p: string): string | null {
  try { return fs.realpathSync(p); } catch { return null; } // @silent-fallback-ok: an unresolvable root or path is simply not a root/acceptable path
}

export type AcceptedDoc = { ok: true; realPath: string; text: string } | { ok: false; status: number; error: string; message: string };

/**
 * Accept a path only if its real path is a regular text file outside the state
 * directory and inside the project directory, the agent home, or the reporting
 * session's own working directory (from the server's record, never the request).
 * The limit exists so the route cannot be used to read arbitrary files.
 */
const OUTSIDE: AcceptedDoc = { ok: false, status: 403, error: 'path-outside-allowed-roots', message: 'The design document must be inside the project, the agent home, or this session\'s working folder, and not in the agent state folder. Copy the plan into the project.' };

export function acceptDesignDocument(deps: DesignReviewRouteDeps, rawPath: unknown, cwd?: string): AcceptedDoc {
  if (typeof rawPath !== 'string' || rawPath.length === 0 || rawPath.length > 4096) {
    return { ok: false, status: 400, error: 'path-invalid', message: 'Pass the absolute path of the design document.' };
  }
  const roots = [deps.projectDir, path.dirname(deps.stateDir)];
  if (cwd) roots.push(cwd);
  const realRoots = roots.map(realOrNull).filter((r): r is string => r !== null);
  const stateReal = realOrNull(deps.stateDir);
  const allowed = (p: string) => realRoots.some((r) => inside(p, r)) && !(stateReal && inside(p, stateReal));
  // Roots first, and one answer for everything outside them, so the route cannot be
  // used to learn which files exist elsewhere on the machine.
  const lexical = path.resolve(deps.projectDir, rawPath);
  const lexicalOk = roots.some((r) => inside(lexical, path.resolve(r))) || realRoots.some((r) => inside(lexical, r));
  if (!lexicalOk) return OUTSIDE;
  const real = realOrNull(lexical);
  if (!real) return { ok: false, status: 404, error: 'path-not-found', message: 'The design document does not exist at that path. Write the plan to a file first.' };
  if (!allowed(real)) return OUTSIDE;
  // Open the resolved path once without following a link swapped in since, and read
  // from that handle, so what is hashed is the file that was checked.
  let fd: number;
  try {
    fd = fs.openSync(real, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
  } catch {
    return { ok: false, status: 404, error: 'path-not-found', message: 'The design document could not be opened.' }; // @silent-fallback-ok: reported to the caller
  }
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile()) return { ok: false, status: 400, error: 'path-not-a-file', message: 'The path is not a regular file.' };
    if (st.size > MAX_DOC_BYTES) return { ok: false, status: 413, error: 'document-too-large', message: 'The design document is larger than 2 MB.' };
    const buf = fs.readFileSync(fd);
    if (buf.subarray(0, 8192).includes(0)) return { ok: false, status: 415, error: 'not-a-text-file', message: 'The design document is not a text file.' };
    return { ok: true, realPath: real, text: buf.toString('utf8') };
  } finally {
    fs.closeSync(fd);
  }
}

export interface RecordOutcome {
  status: number;
  body: Record<string, unknown>;
}

export function recordDesignReviewReport(deps: DesignReviewRouteDeps, raw: unknown, reportingSessionId: string | null): RecordOutcome {
  const parsed = parseRunReport(raw, isKnownReviewModel);
  if (!parsed.ok) return { status: 400, body: { error: parsed.error } };
  const report: DesignRunReport = parsed.report;
  const sessionId = reportingSessionId ?? report.sessionId;
  const rec = sessionId && deps.sessionRecord(sessionId);
  if (!rec || !rec.framework || rec.subscriptionAccountId === '' || sessionId !== report.sessionId) return { status: 409, body: { error: 'unknown-session' } };
  const { reviewerHome, framework } = raw as Record<string, unknown>;
  const codex = rec.framework === CODEX_CLI_FRAMEWORK;
  const defaultHome = codex ? process.env.CODEX_HOME || path.join(os.homedir(), '.codex')
    : process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  const expected = rec.subscriptionAccountId ? deps.accountHome(rec.subscriptionAccountId, rec.framework) : defaultHome;
  if (framework !== rec.framework || ((codex || framework === CLAUDE_CODE_FRAMEWORK) &&
      (!expected || typeof reviewerHome !== 'string' || path.resolve(expected) !== reviewerHome))) {
    return { status: 409, body: { error: 'reviewer-login-mismatch' } };
  }
  // The reader treats a lane attempt as account evidence. Retain other reviewers'
  // model and verdict but never attribute their lane attempts to this login.
  for (const pass of report.passes) {
    if (pass.door !== framework) pass.attempts = pass.attempts.filter(a => a.askedModel !== resolveDesignModel(pass.door));
  }
  const doc = acceptDesignDocument(deps, report.path, rec.cwd);
  if (!doc.ok) return { status: doc.status, body: { error: doc.error, message: doc.message } };
  const fingerprint = designFingerprint(doc.text);
  if (fingerprint !== report.fingerprint) {
    return { status: 409, body: { error: 'document-changed-during-review', message: 'The file changed while it was being reviewed. Run the review again on the file as it stands.' } };
  }
  const ledger = readDesignReviewLedger(deps.stateDir);
  if (ledger.unreadable) return { status: 503, body: { error: 'records-unavailable' } };
  const existing = ledger.runs.find((r) => r.runId === report.runId);
  if (existing) {
    if (existing.fingerprint === report.fingerprint) return { status: 200, body: { recorded: false, duplicate: true, runId: report.runId } };
    return { status: 409, body: { error: 'run-id-conflict' } };
  }
  const machineId = deps.machineId();
  const run: DesignReviewRun = {
    v: 1,
    runId: report.runId,
    machineId,
    recordedAt: new Date().toISOString(),
    path: doc.realPath,
    fingerprint,
    title: designTitle(doc.text),
    sessionId,
    account: rec.subscriptionAccountId ?? null,
    passes: report.passes,
  };
  appendDesignReviewRun(deps.stateDir, run);
  return { status: 201, body: { recorded: true, runId: run.runId } };
}

export function createDesignReviewRoutes(deps: DesignReviewRouteDeps): Router {
  const router = Router();

  router.post('/design/review/runs', (req: Request, res: Response) => {
    const headerSession = req.get('X-Instar-Session-Id');
    const body = (req.body ?? {}) as Record<string, unknown>;
    const sessionId = typeof headerSession === 'string' && headerSession.length > 0 ? headerSession.slice(0, 200)
      : typeof body.sessionId === 'string' ? body.sessionId : null;
    try {
      const out = recordDesignReviewReport(deps, body, sessionId);
      res.status(out.status).json(out.body);
    } catch (err) {
      featureEvidence.record('frontier-design-review', { kind: 'error', reason: 'record-fault' });
      res.status(500).json({ error: 'record-failed', message: operatorError(err, deps.stateDir).slice(0, 200) });
    }
  });
  return router;
}
