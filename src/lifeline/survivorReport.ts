/**
 * SurvivorReport — a machine that only watches tells the person when the leading machine is gone.
 *
 * The harm: on 2026-12-24 a power cut took down both machines that may lead. Others kept running
 * and saw it, and nobody was told until the leading machine itself was back 14 minutes later.
 *
 * Runs in the message reader of a machine that does not read Telegram, on its existing 15-second
 * round. It asks its own server which machines answer. One message after five minutes without the
 * leading machine, one more when somebody leads again. It decides and changes nothing. Its own
 * cut line looks the same from here, so the text says what this machine sees, and Telegram must
 * answer first; without that the round is tried again.
 */
export const SURVIVOR_REPORT_AFTER_MS = 5 * 60_000;

/** The part of `GET /pool` this needs. */
export interface SurvivorPoolView {
  selfMachineId: string | null;
  router: { holder: string | null; holdsLease: boolean } | null;
  machines: Array<{ machineId: string; nickname?: string | null; online?: boolean }>;
}

export interface SurvivorReportDeps {
  enabled(): boolean;
  /** This machine's own view; null when its server does not answer. */
  pool(): Promise<SurvivorPoolView | null>;
  telegramAnswers(): Promise<boolean>;
  send(text: string, episode: string): Promise<void>;
  now?(): number;
  log?(line: string): void;
}

/** Off everywhere: only an explicit `multiMachine.takeoverReadyPool.survivorReport.enabled: true` turns it on. */
export function survivorReportEnabled(config: {
  multiMachine?: { takeoverReadyPool?: { enabled?: boolean; survivorReport?: { enabled?: boolean } } };
}): boolean {
  const pool = config.multiMachine?.takeoverReadyPool;
  return pool?.enabled !== false && pool?.survivorReport?.enabled === true;
}

const list = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export class SurvivorReport {
  private lostSinceMs: number | null = null;
  private reported = false;
  /** Machines that answered since this reader started: one that was away before is not part of this loss. */
  private readonly seenOnline = new Set<string>();
  private busy = false;

  constructor(private readonly d: SurvivorReportDeps) {}

  /** True between the two messages, so the closing one is sent even if this machine reads Telegram by then. */
  get reporting(): boolean { return this.reported; }

  async round(): Promise<void> {
    if (this.busy || !this.d.enabled()) return;
    this.busy = true;
    try { await this.look(); } catch (err) {
      this.d.log?.(`survivor report: this round failed, the next one tries again (${err instanceof Error ? err.message : String(err)})`);
    } finally { this.busy = false; }
  }

  private async look(): Promise<void> {
    const pool = await this.d.pool();
    if (!pool?.router) return;
    const now = (this.d.now ?? Date.now)();
    const name = (m: { machineId: string; nickname?: string | null }): string => m.nickname || 'a machine without a name';
    for (const m of pool.machines) if (m.online) this.seenOnline.add(m.machineId);
    const self = pool.machines.find((m) => m.machineId === pool.selfMachineId);
    const here = self ? name(self) : 'this machine';
    const leader = pool.machines.find((m) => m.machineId === pool.router!.holder);

    if (pool.router.holdsLease || leader?.online) {
      const lostSince = this.lostSinceMs;
      if (this.reported && lostSince !== null) {
        if (!(await this.d.telegramAnswers())) return;
        const minutes = Math.round((now - lostSince) / 60_000);
        await this.d.send(pool.router.holdsLease
          ? `${here} has taken over and answers your messages now.`
          : `${name(leader!)} answers again, after about ${minutes} minutes.`, `${lostSince}:back`);
      }
      this.lostSinceMs = null;
      this.reported = false;
      return;
    }

    this.lostSinceMs ??= now;
    if (this.reported || now - this.lostSinceMs < SURVIVOR_REPORT_AFTER_MS) return;
    const silent = pool.machines.filter((m) => !m.online && m.machineId !== pool.selfMachineId && this.seenOnline.has(m.machineId)).map(name);
    if (silent.length === 0 || !(await this.d.telegramAnswers())) return;
    await this.d.send(
      `${list(silent)} ${silent.length === 1 ? 'has' : 'have'} not answered ${here} for ${SURVIVOR_REPORT_AFTER_MS / 60_000} minutes. ` +
      'Until that changes your messages may stay unanswered. They are kept. I write once more when somebody answers again.',
      `${this.lostSinceMs}:lost`);
    this.reported = true;
  }
}
