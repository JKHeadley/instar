/**
 * May this machine LEAD the test line: queue changes, hand them to test machines, post results, merge?
 *
 * An instar source checkout always may. A machine without one may only while it holds the lead at
 * server start AND has test machines of its own to hand work to (`monitoring.localVerify.peers`).
 * Otherwise it stays the helper it is. A machine whose role changes restarts its server once
 * (core/roleFollowRestart.ts), so this answer is read at start and never has to change in a running server.
 *
 * The checkout is only a marker: the line works in its own clone (`.worktrees/.verify/`) and runs the
 * INSTALLED safe-merge. It grants nothing by itself: every act still asks for the live lead.
 */

import fs from 'node:fs';
import path from 'node:path';

export interface LeadAtStart {
  /** This machine held the lead when the server started. */
  leading: boolean;
  /** `monitoring.localVerify.peers` as configured; anything but a non-empty list is "none". */
  peers: unknown;
}

export function isInstarSourceCheckout(repoPath: string): boolean {
  return fs.existsSync(path.join(repoPath, '.git')) && fs.existsSync(path.join(repoPath, 'scripts', 'safe-merge.mjs'));
}

export function mayLeadTestLine(repoPath: string, lead?: LeadAtStart): boolean {
  if (isInstarSourceCheckout(repoPath)) return true;
  return lead?.leading === true && Array.isArray(lead.peers) && lead.peers.length > 0;
}
