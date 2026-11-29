/**
 * graph-owner-groups-recreate §2.2–2.3: the manifest the owner signs, as a trust change kind.
 *
 * The whole manifest is the proof subject, so the phone's Face ID signature over `approve-widening <requestId>
 * <proposalHash>` covers every title, every conversation, the creator and the members. The card's lines are
 * rendered ONLY from the manifest; line 1 stands alone as the Face ID prompt (InstarApp uses summary[0]).
 */
import { canonicalHash } from './GraphWitnessTypes.js';
import { checkPreview, isSafePreviewText, previewLine, type RecreateEntry } from './GraphOwnerRecreatePlan.js';

export interface RecreateManifestMember { machineId: string; name: string }
export interface RecreateManifest {
  purpose: 'graph-owner-recreate';
  agentId: string;
  sourceHash: string;
  entries: RecreateEntry[];
  creatorMachineId: string;
  members: RecreateManifestMember[];
}

const HEX64 = /^[0-9a-f]{64}$/;
const MACHINE = /^m_[0-9a-f]{32}$/;
const isStr = (v: unknown, max = 400): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;

/** Strict structural check of an untrusted manifest. Null when anything is off; nothing is coerced. */
export function parseRecreateManifest(raw: unknown): RecreateManifest | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const m = raw as Record<string, unknown>;
  const keys = Object.keys(m).sort().join(',');
  if (keys !== 'agentId,creatorMachineId,entries,members,purpose,sourceHash') return null;
  if (m.purpose !== 'graph-owner-recreate' || !isStr(m.agentId, 100) || !isStr(m.sourceHash) || !HEX64.test(m.sourceHash as string)) return null;
  if (!isStr(m.creatorMachineId) || !MACHINE.test(m.creatorMachineId as string)) return null;
  if (!Array.isArray(m.members) || m.members.length < 1 || m.members.length > 16) return null;
  const members: RecreateManifestMember[] = [];
  for (const row of m.members) {
    if (!row || typeof row !== 'object' || Object.keys(row).sort().join(',') !== 'machineId,name') return null;
    const { machineId, name } = row as Record<string, unknown>;
    if (!isStr(machineId) || !MACHINE.test(machineId) || !isStr(name, 100) || !isSafePreviewText(name)) return null;
    members.push({ machineId, name });
  }
  const ids = members.map(x => x.machineId);
  if (new Set(ids).size !== ids.length || [...ids].sort().join() !== ids.join() || !ids.includes(m.creatorMachineId as string)) return null;
  if (!Array.isArray(m.entries) || m.entries.length < 1) return null;
  const entries: RecreateEntry[] = [];
  for (const row of m.entries) {
    if (!row || typeof row !== 'object' || Object.keys(row).sort().join(',') !== 'conversation,oldGroupId,title') return null;
    const { oldGroupId, title, conversation } = row as Record<string, unknown>;
    if (!isStr(oldGroupId, 100) || !isStr(title) || !isSafePreviewText(title)) return null;
    if (!conversation || typeof conversation !== 'object' || Object.keys(conversation).sort().join(',') !== 'chatId,name,platform,topicId') return null;
    const c = conversation as Record<string, unknown>;
    if (c.platform !== 'telegram' || !isStr(c.chatId, 40) || !/^-?\d+$/.test(c.chatId as string) || !Number.isSafeInteger(c.topicId) || !isStr(c.name, 200) || !isSafePreviewText(c.name as string)) return null;
    entries.push({ oldGroupId, title, conversation: { platform: 'telegram', chatId: c.chatId as string, topicId: c.topicId as number, name: c.name as string } });
  }
  const sorted = [...entries].map(e => e.oldGroupId);
  if (sorted.join('\u0000') !== [...sorted].sort().join('\u0000') || new Set(sorted).size !== sorted.length) return null;
  try { checkPreview(entries); } catch { /* @silent-fallback-ok: a preview that fails its own check makes the whole manifest invalid; null is the refusal every caller reports */ return null; }
  return { purpose: 'graph-owner-recreate', agentId: m.agentId as string, sourceHash: m.sourceHash as string, entries, creatorMachineId: m.creatorMachineId as string, members };
}

export const recreatePlanHash = (manifest: RecreateManifest): string => canonicalHash(manifest.entries);

/** The card's lines (§2.3): line 1 is the Face ID prompt and must stand alone. */
export function recreateSummaryLines(manifest: RecreateManifest): string[] {
  const n = manifest.entries.length;
  const names = manifest.members.map(x => x.name).join(', ');
  const creator = manifest.members.find(x => x.machineId === manifest.creatorMachineId)?.name ?? manifest.creatorMachineId;
  return [
    `Start a fresh Conversations group and re-create your ${n} conversation group${n === 1 ? '' : 's'}`,
    `This briefly restarts ${names} and sets aside the old group, kept, not deleted. Created on ${creator}.`,
    ...manifest.entries.map(previewLine),
  ];
}
