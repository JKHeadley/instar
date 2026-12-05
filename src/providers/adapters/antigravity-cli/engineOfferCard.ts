/**
 * D111 (+ P25): the one-tap "set up a second engine" offer during a full Antigravity wall.
 *
 * The D83 capacity-wait notice used to end with "Just say so." D111 turns it into ONE
 * Approve card (Face ID, the internal-key card's rules) that starts the existing
 * deterministic FrameworkLoginDriver sign-in (EnrollmentWizard.start) for ONE recommended
 * engine: Codex when a ChatGPT login is already held or vaulted, else Claude. When no
 * driver applies, the line says the engine will be set up after the reset and names the
 * reset date. P25: when the recommended engine needs a purchase (no plan held), the card
 * and the line state the cost.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { creditVerificationCardPort } from './creditVerification.js';
import type { WorkBoardLike } from './internalKeyAsk.js';
import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from '../../../core/frameworkFacts.js';

export type OfferEngine = typeof CODEX_CLI_FRAMEWORK | typeof CLAUDE_CODE_FRAMEWORK;

export interface EngineRecommendation {
  framework: OfferEngine;
  /** A login of this kind is already held or vaulted (no purchase needed). */
  loginHeld: boolean;
  /** The deterministic sign-in driver can run here. */
  driverAvailable: boolean;
}

/** P25: the plan a purchase would need, in plain words. */
export const ENGINE_PLAN_COST: Readonly<Record<OfferEngine, string>> = Object.freeze({
  [CODEX_CLI_FRAMEWORK]: 'a ChatGPT Plus plan, $20 a month',
  [CLAUDE_CODE_FRAMEWORK]: 'a Claude Pro plan, $20 a month',
});
export const ENGINE_LABEL: Readonly<Record<OfferEngine, string>> = Object.freeze({
  [CODEX_CLI_FRAMEWORK]: 'Codex (ChatGPT)',
  [CLAUDE_CODE_FRAMEWORK]: 'Claude',
});

/** Codex when a ChatGPT login is held or vaulted, else Claude (D111). */
export function recommendEngine(input: { chatgptHeld: boolean; claudeHeld: boolean; driverAvailable: (f: OfferEngine) => boolean }): EngineRecommendation {
  const framework: OfferEngine = input.chatgptHeld ? CODEX_CLI_FRAMEWORK : CLAUDE_CODE_FRAMEWORK;
  return { framework, loginHeld: framework === CODEX_CLI_FRAMEWORK ? input.chatgptHeld : input.claudeHeld, driverAvailable: input.driverAvailable(framework) };
}

export const ENGINE_OFFER_RELATIVE = 'state/agy-engine-offer.json';
/** An unanswered card counts as no answer after this; a decline is not re-asked within the cool-off. */
export const ENGINE_OFFER_TTL_MS = 7 * 24 * 60 * 60_000;
export const ENGINE_OFFER_REASK_MS = 14 * 24 * 60 * 60_000;

interface OfferRecord {
  cardId: string;
  framework: OfferEngine;
  askedAt: string;
  asks: number;
  decision?: { kind: 'approved' | 'declined' | 'no-answer'; at: string };
  startedAt?: string;
  startError?: string;
}

export function engineOfferCardId(agentId: string, asks: number): string {
  return `wc_${crypto.createHash('sha256').update(`agy-engine-offer|${agentId}|${asks}`).digest('hex').slice(0, 16)}`;
}

function fmtDate(ms: number, timeZone?: string): string {
  try {
    return new Date(ms).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', ...(timeZone ? { timeZone } : {}) });
  } catch { return new Date(ms).toUTCString(); } // @silent-fallback-ok — an unknown zone falls back to UTC words
}

export interface EngineOfferDeps {
  stateDir: string;
  agentId: string;
  workBoard: () => WorkBoardLike | null;
  recommend: () => EngineRecommendation;
  /** Start the deterministic sign-in for the engine (EnrollmentWizard.start). */
  startLogin: (framework: OfferEngine) => Promise<void>;
  ownerLine?: (text: string, key: string) => void;
  now?: () => number;
  timeZone?: string;
  log?: (line: string) => void;
}

export class AgyEngineOffer {
  constructor(private readonly d: EngineOfferDeps) {}
  private now(): number { return this.d.now?.() ?? Date.now(); }
  private file(): string { return path.join(this.d.stateDir, ...ENGINE_OFFER_RELATIVE.split('/')); }
  private read(): OfferRecord | null {
    try { return JSON.parse(fs.readFileSync(this.file(), 'utf8')) as OfferRecord; } catch { return null; } // @silent-fallback-ok — no offer yet
  }
  private write(r: OfferRecord): void {
    fs.mkdirSync(path.dirname(this.file()), { recursive: true, mode: 0o700 });
    const tmp = `${this.file()}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(r, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, this.file());
  }

  /**
   * The line that ends the capacity-wait notice. Creates the one card when the offer is
   * live; null = no offer line (already approved and started, or declined in the cool-off).
   */
  offerLine(retryAtMs: number | null): string | null {
    const nowMs = this.now();
    const rec = this.refresh(this.read(), nowMs);
    if (rec?.decision?.kind === 'approved') return null;
    if (rec?.decision && nowMs - Date.parse(rec.decision.at) < ENGINE_OFFER_REASK_MS) return null;
    const recm = this.d.recommend();
    const label = ENGINE_LABEL[recm.framework];
    const cost = recm.loginHeld ? '' : ` It needs ${ENGINE_PLAN_COST[recm.framework]}.`;
    if (!recm.driverAvailable) {
      return retryAtMs !== null && retryAtMs > nowMs
        ? `I'll set up a second AI engine (${label}) after the reset on ${fmtDate(retryAtMs, this.d.timeZone)}, so conversations keep going next time.${cost}`
        : `I'll set up a second AI engine (${label}) after the reset, so conversations keep going next time.${cost}`;
    }
    if (rec && !rec.decision) return `There is one approval waiting in the Instar app (Work, Needs you) to set up ${label} as a second engine.${cost}`;
    const board = this.d.workBoard();
    if (!board) return `If you'd like, I can set up ${label} as a second AI engine so conversations keep going when this happens. Just say so.${cost}`;
    const asks = (rec?.asks ?? 0) + 1;
    const cardId = engineOfferCardId(this.d.agentId, asks);
    const port = creditVerificationCardPort(board);
    const created = port.create({
      cardId,
      title: `Set up ${label} as a second AI engine`,
      need: `All of your Antigravity accounts reached their usage limit. Approve and I start the ${label} sign-in so conversations can keep going the next time this happens.${cost}`,
      recommendation: recm.loginHeld ? 'Approve: you already have this login, so it costs nothing extra.' : `Approve only if you want to pay for ${ENGINE_PLAN_COST[recm.framework]}.`,
      whyYou: recm.loginHeld ? 'It signs in with your own account.' : 'It needs a paid plan on your own account.',
      links: [],
    });
    if (!created.ok && !created.exists) {
      this.d.log?.(`[antigravity] engine offer card not created: ${created.error}`);
      return `If you'd like, I can set up ${label} as a second AI engine so conversations keep going when this happens. Just say so.${cost}`;
    }
    this.write({ cardId, framework: recm.framework, askedAt: new Date(nowMs).toISOString(), asks });
    return `I put one approval in the Instar app (Work, Needs you): tap Approve and I set up ${label} as a second engine.${cost}`;
  }

  /** Read the card; an approval starts the sign-in once. */
  async tick(): Promise<'none' | 'pending' | 'started' | 'declined' | 'failed'> {
    const nowMs = this.now();
    const rec = this.refresh(this.read(), nowMs);
    if (!rec) return 'none';
    if (!rec.decision) return 'pending';
    if (rec.decision.kind !== 'approved') return 'declined';
    if (rec.startedAt) return rec.startError ? 'failed' : 'started';
    rec.startedAt = new Date(nowMs).toISOString();
    try {
      await this.d.startLogin(rec.framework);
      this.write(rec);
      this.d.ownerLine?.(`I started the ${ENGINE_LABEL[rec.framework]} sign-in you approved. I'll tell you when it's ready.`, `agy-engine-offer-started:${rec.cardId}`);
      return 'started';
    } catch (err) {
      rec.startError = err instanceof Error ? err.message : String(err);
      this.write(rec);
      this.d.log?.(`[antigravity] engine sign-in did not start: ${rec.startError}`);
      return 'failed';
    }
  }

  private refresh(rec: OfferRecord | null, nowMs: number): OfferRecord | null {
    if (!rec || rec.decision) return rec;
    const board = this.d.workBoard();
    if (!board) return rec;
    const read = creditVerificationCardPort(board).read(rec.cardId);
    if (read.state === 'approved' || read.state === 'declined') rec.decision = { kind: read.state, at: read.at };
    else if (read.state === 'gone' || nowMs - Date.parse(rec.askedAt) > ENGINE_OFFER_TTL_MS) rec.decision = { kind: 'no-answer', at: new Date(nowMs).toISOString() };
    else return rec;
    this.write(rec);
    return rec;
  }
}
