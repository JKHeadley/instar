import { sendToDegradationReporter, type TrainDeps } from './trainPrefix.js';
/**
 * Rebuild a synthetic base identically on coordinator and worker, inside the
 * caller's isolated object database. No refs, checkouts, hooks or shell.
 */
import { LOCAL_VERIFY_IDENTITY } from './policy.js';
import { isValidSha } from './record.js';
import type { GitStepResult } from './stalePreviewProof.js';

const DATE = '946684800 +0000';
const MESSAGE = 'local-verify train prefix v1';
const IDENT = `${LOCAL_VERIFY_IDENTITY.name} <${LOCAL_VERIFY_IDENTITY.email}> ${DATE}`;

/** Passed to the scoped Git executor on this synthetic commit-tree only. */
export const TRAIN_COMMIT_ENV = Object.freeze({
  GIT_AUTHOR_NAME: LOCAL_VERIFY_IDENTITY.name,
  GIT_AUTHOR_EMAIL: LOCAL_VERIFY_IDENTITY.email,
  GIT_AUTHOR_DATE: DATE,
  GIT_COMMITTER_NAME: LOCAL_VERIFY_IDENTITY.name,
  GIT_COMMITTER_EMAIL: LOCAL_VERIFY_IDENTITY.email,
  GIT_COMMITTER_DATE: DATE,
});

export type TrainGit = (
  args: string[], opts: { write: boolean; operation: string; trainCommit?: boolean },
) => Promise<GitStepResult>;

function oid(s: string): boolean {
  return isValidSha(s) && s !== '0'.repeat(40);
}

/** A single clean merge is necessary but insufficient. Also check the exact commit bytes. */
export async function predictTrainMerge(baseSha: string, headSha: string, git: TrainGit, report?: TrainDeps['onDegradation']):
Promise<{ tree: string; commit: string } | null> {
  if (!oid(baseSha) || !oid(headSha) || baseSha === headSha) return null;
  const step = async (args: string[]): Promise<string | null> => {
    const verb = args[0];
    const r = await git(args, {
      operation: `local-verify:train:${verb}`,
      write: verb === 'merge-tree' || verb === 'commit-tree',
      ...(verb === 'commit-tree' ? { trainCommit: true } : {}),
    });
    return r.status === 0 && r.timedOut === false && !r.overflow ? r.stdout : null;
  };
  const oneId = async (args: string[]) => {
    const raw = await step(args);
    if (!raw) return null;
    const id = raw.replace(/\n$/, '');
    return oid(id) ? id : null;
  };
  try {
    if ((await step(['rev-parse', '--is-shallow-repository']))?.trim() !== 'false') return null;
    for (const sha of [baseSha, headSha]) {
      if (await oneId(['rev-parse', '--verify', `${sha}^{commit}`]) !== sha) return null;
    }
    const ancestor = await oneId(['merge-base', '--all', baseSha, headSha]);
    if (!ancestor || ancestor === headSha) return null;
    const tree = await oneId(['merge-tree', '--write-tree', baseSha, headSha]);
    if (!tree || tree === baseSha || tree === headSha) return null;
    const commit = await oneId(['commit-tree', tree, '-p', baseSha, '-p', headSha, '-m', MESSAGE]);
    if (!commit || commit === tree || commit === baseSha || commit === headSha) return null;
    const raw = await step(['cat-file', 'commit', commit]);
    const expected = `tree ${tree}\nparent ${baseSha}\nparent ${headSha}\nauthor ${IDENT}\ncommitter ${IDENT}\n\n${MESSAGE}\n`;
    return raw === expected ? { tree, commit } : null;
  } catch {
    sendToDegradationReporter(report, 'predicted Git merge', 'refuse the synthetic base');
    return null; // Refused, unavailable or inconsistent Git evidence never yields a base.
  }
}
