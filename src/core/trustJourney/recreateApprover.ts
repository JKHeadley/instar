/**
 * graph-owner-groups-recreate §2.3 rules 2 and 2a: which device may approve a re-creation.
 *
 * - An actual phone, by what the registry records (deviceKind is app-declared, see 2b; a recorded computer refuses).
 * - Paired by an allowed path: approvedVia in {owner-phone, telegram-dm}. A denylist would miss new paths, so this is
 *   an allowlist: dashboard-pin, owner-agent, local-install, at-computer, person-phone and team-invite all refuse.
 * - Its current approval acceptance is rooted in a phone: either `local-install` on that phone itself, or an
 *   `accept-device` chain whose every link is a phone, with no `local-override` anywhere. A missing link or an
 *   approver whose kind is unknown refuses: the check never passes on absence.
 *
 * Known limit (2c, accepted by the Chief of Staff 3bdbfd30): the server cannot prove a key lives on a physical phone
 * (no App Attest). These rules refuse what is declared or recorded as a computer, a browser or an agent-reachable path.
 */
import type { DeviceSnapshot } from './AccountPathService.js';
import type { DeviceAcceptanceRecord, DeviceApprovalRecord } from './TrustJourneyStore.js';

export const RECREATE_APPROVED_VIA_ALLOWLIST: readonly string[] = Object.freeze(['owner-phone', 'telegram-dm']);
const MAX_CHAIN = 8;

export interface RecreateApproverDeps {
  device(deviceId: string): (DeviceSnapshot & { approvedVia?: string | null }) | null;
  currentAcceptance(deviceId: string): DeviceAcceptanceRecord | null;
  acceptanceHistory(): Array<DeviceAcceptanceRecord & { withdrawn: boolean }>;
  deviceApproval(approvalId: string): DeviceApprovalRecord | null;
}

export type RecreateApproverVerdict = { ok: true } | { ok: false; reason: string };

function rooted(acc: DeviceAcceptanceRecord, deps: RecreateApproverDeps, depth: number): boolean {
  if (depth > MAX_CHAIN || acc.via === 'local-override') return false;
  const dev = deps.device(acc.deviceId);
  if (!dev || dev.deviceKind !== 'phone') return false;
  // Every phone in the chain, not only the approver, must have been paired by an allowed path.
  if (!dev.approvedVia || !RECREATE_APPROVED_VIA_ALLOWLIST.includes(dev.approvedVia)) return false;
  if (acc.via === 'local-install') return true;
  if (acc.via !== 'accept-device' || !acc.approvalId) return false;
  const approval = deps.deviceApproval(acc.approvalId);
  if (!approval) return false;
  const parent = deps.acceptanceHistory().find(a => a.acceptanceId === approval.approverAcceptanceId);
  if (!parent || parent.deviceId !== approval.approverDeviceId) return false;
  return rooted(parent, deps, depth + 1);
}

export function recreateApproverVerdict(deviceId: string, deps: RecreateApproverDeps): RecreateApproverVerdict {
  const dev = deps.device(deviceId);
  if (!dev || !dev.active) return { ok: false, reason: 'recreate-approver-not-active' };
  if (dev.deviceKind !== 'phone') return { ok: false, reason: 'recreate-approver-not-phone' };
  if (!dev.approvedVia || !RECREATE_APPROVED_VIA_ALLOWLIST.includes(dev.approvedVia)) return { ok: false, reason: 'recreate-approver-paired-by-disallowed-path' };
  const acc = deps.currentAcceptance(deviceId);
  if (!acc) return { ok: false, reason: 'recreate-approver-no-acceptance' };
  if (!rooted(acc, deps, 0)) return { ok: false, reason: 'recreate-approver-not-rooted-in-phone' };
  return { ok: true };
}
