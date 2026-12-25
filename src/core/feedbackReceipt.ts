/**
 * One feedback report's receipt, looked up by its number (GET /feedback/:id).
 *
 * It keeps three things apart that are easy to mix up: whether the report is in this machine's own
 * list, whether it reached the maintainers, and whether a fix is confirmed. Being received, or being
 * worked on, is never presented as a fix: nothing here has evidence for one, so `fix` always says so.
 */

import type { FeedbackItem } from './types.js';

export interface ReceiptLine<S extends string> { state: S; text: string }

export interface FeedbackReceipt {
  id: string;
  title: string;
  /** Version the report names, or null when it is not known. */
  instarVersion: string | null;
  submittedAt: string | null;
  storage: ReceiptLine<'stored-here' | 'not-in-list'>;
  delivery: ReceiptLine<'received' | 'sent' | 'waiting' | 'off'>;
  fix: ReceiptLine<'not-confirmed'>;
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

/** Null when neither the local list nor the intake holds the report. */
export function buildFeedbackReceipt(id: string, sources: { local: FeedbackItem | null; intake: IntakeReport | null; sendingOn: boolean }): FeedbackReceipt | null {
  const { local, intake, sendingOn } = sources;
  if (!local && !intake) return null;
  const version = text(local?.instarVersion) ?? text(intake?.instarVersion);
  return {
    id,
    title: text(local?.title) ?? text(intake?.title) ?? 'Untitled report',
    instarVersion: version === '0.0.0' ? null : version,
    submittedAt: text(local?.submittedAt) ?? text(intake?.submittedAt) ?? text(intake?.receivedAt),
    storage: local
      ? { state: 'stored-here', text: 'Saved in this machine’s list.' }
      : { state: 'not-in-list', text: 'Not in this machine’s list. The list drops older reports, and each machine keeps its own.' },
    delivery: intake
      ? { state: 'received', text: 'Received by the maintainers.' }
      : local!.forwarded
        ? { state: 'sent', text: 'Sent, and accepted by the maintainers’ inbox.' }
        : sendingOn
          ? { state: 'waiting', text: 'Not delivered yet. This machine tries again by itself.' }
          : { state: 'off', text: 'Not delivered. Sending reports is switched off on this agent.' },
    fix: { state: 'not-confirmed', text: 'No fix is confirmed for this report.' },
  };
}
