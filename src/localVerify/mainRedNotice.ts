/**
 * One message to the session that operates the line when `main` goes red, and one when it is
 * green again; never a repeat in between (2026-12-09: main was red for an hour and the only alert
 * was a quiet attention row that had stayed open since 20 Nov, so a fresh red read as old news).
 * Pure: the service sends what this returns through its operator notifier.
 */
export interface LineNotice { subject: string; body: string }

export class MainRedNotice {
  private redHead: string | null = null;

  /** `main` is red on `redHead`: a message once per red spell (a new red head while still red is not news), else null. */
  onRed(redHead: string, failingFiles: readonly string[], heldPrs: number, lastGreenHead: string | null = null): LineNotice | null {
    if (this.redHead !== null) return null;
    this.redHead = redHead;
    const files = failingFiles.length ? failingFiles.join(', ') : 'a file not yet named';
    return {
      subject: `Main is red on ${redHead.slice(0, 12)}: ${files}`,
      body: `main is red on head ${redHead.slice(0, 12)}, failing ${files}. Check landings after the last green commit (${lastGreenHead ?? 'unknown'}) through the failed commit (${redHead}). ${heldPrs} PR${heldPrs === 1 ? '' : 's'} held until it is green. A fix runs first when its diff touches the failing file or its title or body names it.`,
    };
  }

  /** `main` is green again on `head`: a message only if a red was announced. */
  onGreen(head: string): LineNotice | null {
    if (this.redHead === null) return null;
    const was = this.redHead;
    this.redHead = null;
    return { subject: `Main is green again on ${head.slice(0, 12)}`, body: `main is green on ${head.slice(0, 12)} (it was red on ${was.slice(0, 12)}). Held PRs run again.` };
  }
}
