/**
 * The owner-facing text of the bound board-policy confirmation card
 * (docs/specs/bound-board-policy-approval.md §0; Identity rulings 292545f9 and 50d4ac30 point 6).
 *
 * Pure text: no I/O, so the exact words are unit-tested and bound into the request hash.
 * The card quotes the owner's own recorded reply and states the current count explicitly. When the
 * count has grown since the owner's reply, it says so, because a material increase needs his
 * informed assent in this same card (292545f9).
 */

export interface BoundCardFacts {
  /** The owner's recorded words, verbatim, and when he said them (a display date, e.g. "22 November"). */
  ownerQuote?: { text: string; when: string };
  /** How many cards that earlier ask said would start. */
  countWhenAsked: number;
  /** Cards that start now: the snapshot size. 0 = none waits; the approval then covers new cards only. */
  startNow: number;
  /** Cards paused for other reasons; they stay paused and still ask when unpaused (50d4ac30 point 6). */
  pausedOther: number;
  /** The owner's record on earlier internal cards. */
  record: { approvedUnchanged: number; changed: number; declined: number };
  /** Minutes until the card expires. */
  ttlMinutes: number;
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

function windowText(minutes: number): string {
  if (minutes % 60 === 0) return plural(minutes / 60, 'hour', 'hours');
  return plural(minutes, 'minute', 'minutes');
}

/**
 * The card body, in plain words. The same text is hashed into the request (`change.cardText`).
 * Card standard C13: at most 60 visible words, a few short lines; everything else (each card, the
 * record, the expiry) is in Details. The paused-cards line stays on the card (50d4ac30 point 6).
 */
export function boundBoardPolicyCardText(f: BoundCardFacts): string {
  const grew = f.ownerQuote && f.startNow !== f.countWhenAsked ? ` (it was ${f.countWhenAsked})` : '';
  const starts = f.startNow
    ? `${plural(f.startNow, 'waiting card', 'waiting cards')}${grew}, then new agent-only cards. Anything sent outside still asks you.`
    : 'every new agent-only card by itself. None is waiting today. Anything sent outside still asks you.';
  // Without a recorded earlier reply (the owner pressed widen on the Work page), the card makes no quote.
  const lines = [
    'Let agent-only work cards start by themselves',
    f.ownerQuote ? `On ${f.ownerQuote.when} you said "${f.ownerQuote.text}". That now starts ${starts}` : `This starts ${starts}`,
  ];
  if (f.pausedOther > 0) lines.push(`${plural(f.pausedOther, 'paused card stays', 'paused cards stay')} paused.`);
  lines.push('Recommended: Approve. Decline keeps asking card by card; you can say why.');
  return lines.join('\n');
}

/** The Details header: the record and expiry that do not fit on the card. */
export function boundBoardPolicyDetailsHeader(f: BoundCardFacts): string {
  return [
    `Of earlier internal cards, you approved ${f.record.approvedUnchanged} unchanged, changed ${f.record.changed} and declined ${f.record.declined}.`,
    'If any of these cards changes before you tap, nothing is approved and, when it can be, a card with the current list is sent.',
    `The ${plural(f.pausedOther, 'card', 'cards')} paused for other reasons will still ask you when their pause is lifted.`,
    `This request expires in ${windowText(f.ttlMinutes)}.`,
  ].join('\n');
}
