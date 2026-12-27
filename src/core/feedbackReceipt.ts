/**
 * One feedback report's receipt, looked up by its number (GET /feedback/:id).
 *
 * It keeps three things apart that are easy to mix up: whether the report is in this machine's own
 * list, whether it reached the maintainers, and whether a fix is confirmed. Being received, or being
 * worked on, is never presented as a fix: `fix` names a version only when the installed release notes
 * declare one (reportFixes.ts) that is newer than the version the report was filed on.
 */

import { compareSemver } from './MigratorStepEngine.js';
import type { FeedbackItem } from './types.js';

export interface ReceiptLine<S extends string> { state: S; text: string }

export interface FeedbackReceipt {
  id: string;
  title: string;
  /** Version the report names, or null when it is not known. */
  instarVersion: string | null;
  submittedAt: string | null;
  storage: ReceiptLine<'stored-here' | 'not-in-list'>;
  delivery: ReceiptLine<'received' | 'sent' | 'waiting' | 'stays-here' | 'off'>;
  fix: ReceiptLine<'fixed-here' | 'starts-with-restart' | 'not-confirmed'>;
}

/** The report as the maintainers' intake holds it, when this machine runs that intake. */
export interface IntakeReport { title?: unknown; instarVersion?: unknown; submittedAt?: unknown; receivedAt?: unknown }

/** A typed report number: spaces and capitals are forgiven, a missing "fb-" is added. Null when it cannot be one. */
export function normalizeReportNumber(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().toLowerCase();
  const id = value.startsWith('fb-') ? value : `fb-${value}`;
  return /^fb-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && id.length <= 64 ? id : null;
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);

/** A fix counts only against a known filed version older than it: a report filed on the fixed version or later is a new sighting. */
function fixLine(filedOn: string | null, fixedIn: string | null, running: string | null): FeedbackReceipt['fix'] {
  const comparable = filedOn && fixedIn && running && /^\d+\.\d+\.\d+$/.test(filedOn) && /^\d+\.\d+\.\d+$/.test(running);
  if (!comparable || compareSemver(filedOn, fixedIn) >= 0) return { state: 'not-confirmed', text: 'No fix is confirmed for this report.' };
  return compareSemver(running, fixedIn) >= 0
    ? { state: 'fixed-here', text: `Fixed in Instar ${fixedIn}, according to its release note. This machine runs ${running}, which includes it.` }
    : { state: 'starts-with-restart', text: `Not active here yet. The fix is installed (Instar ${fixedIn}, according to its release note) and starts when Instar next restarts. ${running} is still running.` };
}

/** Whether a report in this machine's list went out, and if not, what is true about that. `allowed`: it may be sent at all (FeedbackManager.canForward). */
export function deliveryLine(s: { forwarded: boolean; sendingOn: boolean; allowed: boolean }): FeedbackReceipt['delivery'] {
  if (s.forwarded) return { state: 'sent', text: 'Sent, and accepted by the maintainers’ inbox.' };
  if (!s.sendingOn) return { state: 'off', text: 'Not delivered. Sending reports is switched off on this agent.' };
  return s.allowed
    ? { state: 'waiting', text: 'Not delivered yet. This machine tries again by itself.' }
    : { state: 'stays-here', text: 'Kept on this machine and not sent.' };
}

/** Null when neither the local list nor the intake holds the report. */
export function buildFeedbackReceipt(id: string, sources: { local: FeedbackItem | null; intake: IntakeReport | null; sendingOn: boolean; allowed: boolean; fixedIn: string | null; running: string | null }): FeedbackReceipt | null {
  const { local, intake, sendingOn, allowed, fixedIn, running } = sources;
  if (!local && !intake) return null;
  const named = text(local?.instarVersion) ?? text(intake?.instarVersion);
  const version = named === '0.0.0' ? null : named;
  return {
    id,
    title: text(local?.title) ?? text(intake?.title) ?? 'Untitled report',
    instarVersion: version,
    submittedAt: text(local?.submittedAt) ?? text(intake?.submittedAt) ?? text(intake?.receivedAt),
    storage: local
      ? { state: 'stored-here', text: 'Saved in this machine’s list.' }
      : { state: 'not-in-list', text: 'Not in this machine’s list. The list drops older reports, and each machine keeps its own.' },
    delivery: intake
      ? { state: 'received', text: 'Received by the maintainers.' }
      : deliveryLine({ forwarded: local!.forwarded === true, sendingOn, allowed }),
    fix: fixLine(version, fixedIn, running),
  };
}
