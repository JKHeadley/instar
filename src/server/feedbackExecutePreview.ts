import { z } from 'zod';
import type { Request, Response } from 'express';
import type { FeedbackExecutorService } from '../feedback-factory/execute/FeedbackExecutorService.js';

export const FEEDBACK_EXECUTE_PREVIEW_PATH = '/feedback-factory/execute/preview';

const publicReason = z.enum([
  'ok', 'disabled', 'dry-run', 'no-source-repo', 'github-unavailable', 'auto-merge-disabled',
  'approver-unset', 'approver-not-independent', 'profile-unenforceable', 'deps-unavailable',
  'not-canonical-owner', 'publish-fork-unset', 'unknown',
]);
const previewSchema = z.object({
  initiativeId: z.string(),
  eligiblePosition: z.number().int().positive().nullable(),
  first: z.boolean(),
  maxStartsPerDay: z.number().int().nonnegative(),
  dryRun: z.boolean(),
  availability: z.object({
    reason: z.preprocess((reason) => publicReason.safeParse(reason).success ? reason : 'unknown', publicReason),
    checkedAt: z.number().nonnegative(),
  }).nullable(),
  ownerMachineId: z.string(),
  ownerEpoch: z.number().int().nonnegative(),
}).refine((preview) => preview.first === (preview.eligiblePosition === 1));

type OwnerBinding = { ownerMachineId: string | null; ownerEpoch: number };

interface PreviewDependencies {
  authorityBinding: () => OwnerBinding | undefined;
  isCanonicalOwner: () => boolean;
  fetchFromOwner: (route: string, expectedOwner: string) => Promise<{ status: number; body: unknown } | null>;
  previewCandidate: FeedbackExecutorService['previewCandidate'];
}

export async function serveFeedbackExecutePreview(req: Request, res: Response, deps: PreviewDependencies): Promise<void> {
  const { initiativeId, delegatedOwner, delegatedEpoch } = req.query;
  if (typeof initiativeId !== 'string' || !/^[\w.:-]{1,120}$/.test(initiativeId)) {
    res.status(400).json({ error: 'initiativeId required' });
    return;
  }
  const unavailable = () => res.status(503).json({ error: 'feedback-preview-unavailable' });
  try {
    const binding = deps.authorityBinding();
    if (!binding?.ownerMachineId || !Number.isSafeInteger(binding.ownerEpoch) || binding.ownerEpoch < 0) {
      unavailable();
      return;
    }
    const { ownerMachineId, ownerEpoch } = binding;
    const bindingIsCurrent = () => {
      const current = deps.authorityBinding();
      return current?.ownerMachineId === ownerMachineId && current.ownerEpoch === ownerEpoch;
    };

    const isCanonical = deps.isCanonicalOwner();
    const delegated = delegatedOwner !== undefined || delegatedEpoch !== undefined;
    if (delegated && (!isCanonical || delegatedOwner !== ownerMachineId || delegatedEpoch !== String(ownerEpoch))) {
      unavailable();
      return;
    }

    if (isCanonical) {
      const preview = deps.previewCandidate(initiativeId);
      if (!deps.isCanonicalOwner() || !bindingIsCurrent()) {
        unavailable();
        return;
      }
      if (preview.error) {
        res.status(503).json({ error: 'feedback-preview-unavailable', reason: preview.error });
        return;
      }
      const projected = previewSchema.safeParse({ ...preview, ownerMachineId, ownerEpoch });
      if (projected.success) res.json(projected.data);
      else unavailable();
      return;
    }

    const query = new URLSearchParams({ initiativeId, delegatedOwner: ownerMachineId, delegatedEpoch: String(ownerEpoch) });
    const fetched = await deps.fetchFromOwner(`${FEEDBACK_EXECUTE_PREVIEW_PATH}?${query}`, ownerMachineId);
    if (fetched?.status === 200 && bindingIsCurrent() && !deps.isCanonicalOwner()) {
      const preview = previewSchema.safeParse(fetched.body);
      if (preview.success && preview.data.initiativeId === initiativeId
        && preview.data.ownerMachineId === ownerMachineId && preview.data.ownerEpoch === ownerEpoch) {
        res.json(preview.data);
        return;
      }
    }
    unavailable();
  } catch {
    // @silent-fallback-ok: report unavailable without turning a failed read into an ineligible result.
    unavailable();
  }
}
