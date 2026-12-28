import { CLAUDE_CODE_FRAMEWORK } from './frameworkFacts.js';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { KNOWN_MODEL_IDS } from './ModelTierEscalation.js';
import { CITATION_MAX_AGE_MS, checkCitation, type CitationDeps } from './topicCreationProvenance.js';
import type { TopicProfileWriteSurface } from './topicProfileWriteSurface.js';

// This grammar is a command, never a substring match or a model's interpretation.
export function parseOwnerModelOrder(text: string) {
  const paragraphs = text.trim().split(/\r?\n\r?\n/);
  const command = paragraphs.pop()!;
  // The only compound form is an affirmative catalog request for this same
  // version, optionally followed by the CLI update. Never search arbitrary prose.
  const match = /^(all sessions|topic ([1-9]\d{0,14})) using (opus|sonnet) (\d+)\.(\d+) should swap(?: immediately)? to (opus|sonnet) (\d+)\.(\d+)[.!]?$/i.exec(command);
  if (!match) return null;
  if (paragraphs.length) {
    const request = /^(?:also, )?(?:please )?update instar to support and use opus (\d+\.\d+) and sonnet (\d+\.\d+)\.?$/i.exec(paragraphs[0]);
    if (!request || paragraphs.length > 2 ||
        (paragraphs.length === 2 && !/^update claude code if needed\.?$/i.test(paragraphs[1])) ||
        request[1] !== request[2] || request[1] !== match[7] + '.' + match[8]) return null;
  }
  const from = ['claude', match[3].toLowerCase(), match[4], match[5]].join('-');
  const to = ['claude', match[6].toLowerCase(), match[7], match[8]].join('-');
  return from === to ? null : { from, to, target: match[2] };
}

export interface OrderSession {
  topic: string;
  generation: string;
  framework?: string;
  model?: string;
}

export interface OwnerModelOrderInput {
  text: string;
  source: number;
  messageId: number;
  sender: string;
  stateDir: string;
  citation: CitationDeps;
  sessions(): OrderSession[];
  // Includes the ownership epochs, source and target addresses and profile revision.
  snapshot(topic: string): string | null;
  surface: Pick<TopicProfileWriteSurface, 'applyWrite' | 'currentRegime'>;
}

// Both paths consume the same Telegram message at most once, even across restarts.
export function claimModelOrder(stateDir: string, sender: string, ref: { topicId: number; messageId: number },
  details: Record<string, unknown>): boolean {
  const folder = path.join(stateDir, 'local-state', 'owner-model-orders');
  const id = createHash('sha256').update(JSON.stringify([sender, ref])).digest('hex');
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  try {
    fs.writeFileSync(path.join(folder, id + '.json'), JSON.stringify({ ...ref, ...details }), { flag: 'wx', mode: 0o600, flush: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw err;
  }
  return true;
}

/** Only the live first-party Telegram handler calls this. A citation in a POST grants nothing. */
export async function handleOwnerModelOrder(input: OwnerModelOrderInput): Promise<string | null> {
  const order = parseOwnerModelOrder(input.text);
  if (!order || !Number.isSafeInteger(input.source) || input.source <= 0 ||
      !Number.isSafeInteger(input.messageId) || input.messageId <= 0) return null;
  const ref = { topicId: input.source, messageId: input.messageId };
  const original = checkCitation(ref, input.citation);
  if (!original.ok || original.cited.uid !== input.sender || original.text !== input.text) return null;
  const live = () => {
    const regime = input.surface.currentRegime();
    return regime.enabled && !regime.dryRun;
  };
  if (!live() || ![order.from, order.to].every(id => KNOWN_MODEL_IDS[CLAUDE_CODE_FRAMEWORK].includes(id))) return null;

  const matches = (s: OrderSession) => s.framework === CLAUDE_CODE_FRAMEWORK && s.model === order.from
    && !!s.generation && /^[1-9]\d*$/.test(s.topic) && (!order.target || order.target === s.topic);
  const sessions = input.sessions();
  const targets = sessions.filter(matches).map(s => ({ ...s, snapshot: input.snapshot(s.topic) }))
    .filter(s => s.snapshot !== null && sessions.filter(t => t.topic === s.topic).length === 1);
  if (!targets.length) return null;
  const excluded = sessions.filter(matches).length - targets.length;

  // One claim per original event, before the first await. Redelivery cannot expand
  // a partial batch to new sessions, including after a process restart.
  if (!claimModelOrder(input.stateDir, input.sender, ref, {
    at: original.cited.at, from: order.from, to: order.to,
    targets: targets.map(t => [t.topic, t.generation]),
  })) return 'I already received this order. I did not repeat it.';

  const unchanged: string[] = [];
  const saved: string[] = [];
  const inactive: string[] = [];
  const skipped: string[] = [];
  for (const target of targets) {
    const eligible = () => {
      const current = input.sessions().filter(s => s.topic === target.topic);
      return current.length === 1 && current[0].generation === target.generation && matches(current[0])
        && input.snapshot(target.topic) === target.snapshot && live()
        && input.citation.now() - Date.parse(original.cited.at) <= CITATION_MAX_AGE_MS;
    };
    try {
      const result = await input.surface.applyWrite({
        topicKey: target.topic, principal: { kind: 'operator', platform: 'telegram', uid: input.sender },
        origin: 'conversational', patch: { model: order.to },
        ownerOrder: { ...ref, eligible },
      });
      if (result.ok && result.persistentInactive) inactive.push(target.topic);
      if (result.ok && result.noop) {
        unchanged.push(target.topic);
        continue;
      }
      if (result.ok && result.appliedLive?.includes('model')) {
        saved.push(target.topic);
        continue;
      }
    } catch (err) {
      console.warn('[owner-model-order] Could not confirm write for topic', target.topic, (err as Error).name);
    }
    skipped.push(target.topic);
  }
  return [
    saved.length ? 'I saved ' + order.to + ' for the next launch of these topics — ' + saved.join(', ') + '.' : '',
    inactive.length ? 'Persistent thinking stays saved for topics ' + inactive.join(', ') + '. It applies only when Codex runs GPT-6.3 Astra.' : '',
    skipped.length ? 'I could not confirm the change for ' + skipped.join(', ') + '.' : '',
    excluded ? 'I could not verify eligibility for ' + excluded + ' other matching sessions.' : '',
    unchanged.length ? 'The model was already set for ' + unchanged.join(', ') + '. An earlier scheduled switch can still restart those sessions.' : '',
    saved.length ? 'I left the newly changed conversations open to preserve their history.' : '',
  ].filter(Boolean).join(' ');
}

/** Once the order has been handled, an acknowledgement failure cannot reissue it. */
export async function remainingAfterModelOrder(text: string, acknowledge: () => Promise<void>): Promise<string> {
  const remaining = text.trim().split(/\r?\n\r?\n/).slice(0, -1).join('\n\n');
  try {
    await acknowledge();
  } catch (err) {
    console.warn('[owner-model-order] Could not deliver the result of the handled order.',
      err instanceof Error ? err.name : 'unknown failure');
  }
  return remaining;
}
