/** Coordinator-side prediction. Only the immutable input commits can come from a remote.
 * Synthetic commits live in one private, throwaway object database for the complete train.
 */
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { isLocalVerifyClonePath } from '../core/SafeGitExecutor.js';
import { isValidSha } from './record.js';
import { bareConfigTemplate } from './orchestrator.js';
import { realScratchGit, STALE_PREVIEW_LIMITS, type ScratchGitRunner } from './stalePreviewProof.js';
import { predictTrainMerge, type TrainGit } from './trainGit.js';
import { planTrainPrefix, type TrainDeps, type TrainPlan, type TrainSnapshot } from './trainPrefix.js';

export interface TrainPlanInput {
  verifyRoot: string;
  remoteUrl: string;
  snapshot: TrainSnapshot;
  /** Without a live callback this is only a prediction. The coordinator must recheck before reservation. */
  isCurrent?: TrainDeps['isCurrent'];
}

let busy = false;
const MAX_CARS = 10; // Matches the maximum number of open stack intents.
const remote = /^(?:https:\/\/github\.com\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\.git|(?:file:\/\/)?\/[A-Za-z0-9_./-]+)$/;

async function removeScratch(dir: string, verifyRoot: string): Promise<void> {
  await SafeFsExecutor.safeRm(dir, {
    recursive: true, force: true, operation: 'local-verify:train-scratch', localVerifyScopeOk: { verifyRoot },
  });
}

type ScratchLocation = Pick<TrainPlanInput, 'verifyRoot' | 'remoteUrl'>;
type ScratchDeps = { onDegradation?: TrainDeps['onDegradation']; git?: ScratchGitRunner; now?: () => number };
type Prepare = (ids: readonly string[]) => Promise<boolean>;

// A borrowed object directory must stand on its own. A partial clone can
// hide a missing commit behind lazy retrieval. Scratch owns its own config.
function completeStore(dir: string, ownAlternate = false): boolean {
  const info = path.join(dir, 'objects', 'info');
  const config = path.join(dir, 'config');
  return !fs.existsSync(path.join(dir, 'shallow'))
    && !fs.existsSync(path.join(dir, 'info', 'grafts'))
    && (ownAlternate || !fs.existsSync(path.join(info, 'alternates')))
    && !fs.existsSync(path.join(info, 'http-alternates'))
    && fs.lstatSync(config).isFile() && fs.statSync(config).size <= 64 * 1024
    && !/promisor|partialclone|^\s*\[include/im.test(fs.readFileSync(config, 'utf8'))
    && !fs.readdirSync(path.join(dir, 'objects', 'pack')).some(f => f.endsWith('.promisor'));
}

async function withTrainScratch<T>(
  input: ScratchLocation, deps: ScratchDeps, current: () => boolean,
  work: (prepare: Prepare, step: TrainGit) => Promise<T | null>,
): Promise<T | null> {
  if (busy || !input || typeof input.verifyRoot !== 'string' || !path.isAbsolute(input.verifyRoot)
    || typeof input.remoteUrl !== 'string' || !remote.test(input.remoteUrl)) return null;
  const root = path.resolve(input.verifyRoot);
  const home = path.join(root, 'train');
  const git = deps.git ?? realScratchGit;
  const now = deps.now ?? Date.now;
  const deadline = now() + STALE_PREVIEW_LIMITS.totalMs;
  const { remoteUrl } = input;
  let scratch: string | undefined;
  busy = true;
  try {
    const live = () => now() < deadline && current();
    const step: TrainGit = async (args, options) => {
      if (!scratch || !live()) throw new Error('train reservation or budget expired');
      const limit = args[0] === 'fetch' ? STALE_PREVIEW_LIMITS.fetchMs : STALE_PREVIEW_LIMITS.stepMs;
      const timeoutMs = Math.min(limit, deadline - now());
      if (timeoutMs <= 0) throw new Error('train prediction timeout');
      const r = await git(args, { ...options, verifyRoot: root, gitDir: scratch, timeoutMs });
      if (!live() || r.timedOut || r.overflow) throw new Error('train step unavailable');
      return r;
    };

    const prepare: Prepare = async commits => {
      if (scratch || !live() || commits.length < 2 || commits.length > MAX_CARS + 1
        || !commits.every(id => isValidSha(id) && id !== '0'.repeat(40))
        || new Set(commits).size !== commits.length) return false;
      if (!isLocalVerifyClonePath(home, root) || /[\r\n]/.test(root)) return false;
      fs.mkdirSync(home, { recursive: true, mode: 0o700 });
      if (!fs.lstatSync(home).isDirectory()) return false;
      for (const name of fs.readdirSync(home)) {
        if (!/^prefix-[a-zA-Z0-9]{6}$/.test(name)) continue;
        const dir = path.join(home, name);
        const stat = fs.lstatSync(dir);
        if (stat.isDirectory() && now() - stat.mtimeMs > STALE_PREVIEW_LIMITS.leftoverMs) {
          await removeScratch(dir, root);
          if (!live()) return false;
        }
      }
      scratch = fs.mkdtempSync(path.join(home, 'prefix-'));
      const init = await step(['init', '--bare', '--quiet', '--template=', scratch], { operation: 'local-verify:train:init', write: true });
      if (init.status !== 0) return false;
      fs.writeFileSync(path.join(scratch, 'config'), bareConfigTemplate(remoteUrl), { mode: 0o600 });
      const source = path.join(root, 'repo.git');
      const objects = path.join(source, 'objects');
      let fetch = true;
      if (fs.existsSync(objects)) {
        if (!isLocalVerifyClonePath(objects, root) || !completeStore(source)) return false;
        fs.writeFileSync(path.join(scratch, 'objects', 'info', 'alternates'), objects + '\n', { flag: 'wx', mode: 0o600 });
        fetch = false;
        for (const id of commits) {
          const probe = await step(['cat-file', '-e', `${id}^{commit}`], { operation: 'local-verify:train:presence', write: false });
          if (probe.status !== 0) { fetch = true; break; }
        }
      }
      if (fetch) {
        const result = await step(['fetch', '--no-tags', '--no-recurse-submodules', '--no-write-fetch-head', 'origin', ...commits],
          { operation: 'local-verify:train:fetch', write: true });
        if (result.status !== 0) return false;
      }
      if (!completeStore(scratch, true)) return false;
      const shallow = await step(['rev-parse', '--is-shallow-repository'], { operation: 'local-verify:train:history', write: false });
      if (shallow.status !== 0 || shallow.stdout.trim() !== 'false') return false;
      // A merge-base walk can end before a missing ancestor. Walk all parents
      // without printing history or running any diff drivers.
      const history = await step(['log', '--format=', '--no-patch', '--no-notes', '--no-show-signature', ...commits, '--'],
        { operation: 'local-verify:train:history', write: false });
      return history.status === 0 && !history.stderr.trim() && !history.stdout.trim();
    };

    const plan = await work(prepare, step);
    if (scratch) {
      await removeScratch(scratch, root);
      scratch = undefined;
    }
    return plan && live() ? plan : null;
  } catch {
    return null; // An unavailable scratch repository is never a partially usable plan.
  } finally {
    try {
      if (scratch) await removeScratch(scratch, root);
    } catch { /* @silent-fallback-ok: the next prediction sweeps old private scratch directories. */ }
    busy = false;
  }
}

async function separateHistory(parent: string, child: string, step: TrainGit): Promise<boolean> {
  const opts = { operation: 'local-verify:train:independence', write: false };
  for (const sha of [parent, child]) {
    const commit = await step(['rev-parse', '--verify', `${sha}^{commit}`], opts);
    if (commit.status !== 0 || commit.stdout.trim() !== sha) return false;
  }
  const bases = await step(['merge-base', '--all', parent, child], opts);
  const base = bases.stdout.trim();
  if (bases.status !== 0 || !isValidSha(base) || base === parent || base === child || base === '0'.repeat(40)) return false;
  for (const [a, b] of [[parent, child], [child, parent]]) {
    const ancestor = await step(['merge-base', '--is-ancestor', a, b], opts);
    if (ancestor.status !== 1 || ancestor.stderr || ancestor.stdout) return false;
  }
  return true;
}

/** Fallback after a lost train. It is never safe to infer independence from an unavailable parent. */
export async function independentHeads(
  input: ScratchLocation & { parent: string; child: string }, deps: ScratchDeps = {},
): Promise<boolean> {
  if (!input) return false;
  const { parent, child } = input;
  return await withTrainScratch(input, deps, () => true, async (prepare, step) =>
    await prepare([parent, child]) && await separateHistory(parent, child, step)) === true;
}

export async function computeTrainPlan(input: TrainPlanInput, deps: ScratchDeps = {}): Promise<TrainPlan | null> {
  if (!input || !Array.isArray(input.snapshot?.cars) || input.snapshot.cars.length > MAX_CARS) return null;
  let pinned: TrainSnapshot | undefined;
  const current = () => !!pinned && (!input.isCurrent || input.isCurrent(pinned) === true);
  return withTrainScratch(input, deps, current, async (prepare, step) => {
    let prepared = false;
    return planTrainPrefix(input.snapshot, {
      onDegradation: deps.onDegradation,
      isCurrent: snapshot => { pinned = snapshot; return current(); },
      mergeTree: async (base, head) => {
        if (!pinned) return null;
        if (!prepared) {
          const heads = pinned.cars.map(c => c.headSha);
          if (!await prepare([pinned.mainSha, ...heads])) return null;
          for (let i = 1; i < heads.length; i++) {
            for (let j = 0; j < i; j++) {
              if (!await separateHistory(heads[j], heads[i], step)) return null;
            }
          }
          prepared = true;
        }
        return predictTrainMerge(base, head, step, deps.onDegradation);
      },
    });
  });
}
