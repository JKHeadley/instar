/**
 * What a card with buttons looks like after its answer: the old text stays, one line says what was decided, and the
 * buttons that no longer do anything are gone. Pure; the Telegram adapter sends the result as one edit.
 */

export const NO_LONGER_OPEN = 'This offer is no longer open.';

/**
 * What a button's handler answers. A plain text is only the pop-up: nothing was decided, the card stays as it is.
 * `line` stands under the card from then on, so it must still be true tomorrow. Without it the card only says that it
 * is closed (`closed`, or the usual sentence), and only when no answer stands there. `open` names the buttons that still work; without it none does.
 */
export type TapAnswer = string | {
  text: string;
  line?: string;
  closed?: string;
  open?: (data: string) => boolean;
  /** For an answer that is only known later: its line, or null when the card must stay as it is. */
  later?: Promise<string | null>;
};

export type CardButton = { text: string; callback_data?: string };
/** The message a button was tapped on. An older lifeline forwards neither its text nor its buttons. */
export interface TappedCard {
  text?: string;
  entities?: unknown[];
  rows?: CardButton[][];
}

/** The card a lifeline forwarded with a tap, as Telegram names its parts. Anything of another shape is left out. */
export function tappedCard(raw: unknown): { text?: string; entities?: unknown[]; reply_markup?: { inline_keyboard: CardButton[][] } } {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const isRow = (r: unknown): r is CardButton[] => Array.isArray(r) && r.every((b) => !!b && typeof b === 'object' && typeof (b as CardButton).text === 'string');
  return {
    ...(typeof c.text === 'string' ? { text: c.text } : {}),
    ...(Array.isArray(c.entities) ? { entities: c.entities } : {}),
    ...(Array.isArray(c.rows) && c.rows.every(isRow) ? { reply_markup: { inline_keyboard: c.rows } } : {}),
  };
}

export type SettledCard = { text?: string; entities?: unknown[]; rows: CardButton[][] };

/**
 * `answered`: the lines already put under this card. Two quick taps on one list both carry its first text, so a line the
 * tapped message does not show yet is added again. Null: nothing to change.
 */
export function settleCard(card: TappedCard, answer: { line?: string; closed?: string; open?: (data: string) => boolean }, answered: readonly string[] = []): SettledCard | null {
  const { open, line } = answer;
  // Without the buttons nobody can tell which ones to keep.
  if (!card.rows && open) return null;
  const rows = (card.rows ?? []).map((row) => row.filter((b) => !!open && (b.callback_data === undefined || open(b.callback_data)))).filter((row) => row.length > 0);
  if (typeof card.text !== 'string' || !card.text) return { rows };
  const shown = new Set(card.text.split('\n'));
  const lines = [...new Set([...answered, ...(line ? [line] : [])])].filter((l) => !shown.has(l));
  if (!line && rows.length === 0 && answered.length === 0 && !hasAnswer(card.text)) lines.push(answer.closed ?? NO_LONGER_OPEN);
  const text = lines.length ? `${card.text}${hasAnswer(card.text) ? '\n' : '\n\n'}${lines.join('\n')}` : card.text;
  return { text, ...(card.entities ? { entities: card.entities } : {}), rows };
}

/** True when the last line of a card is one of the lines written here. */
function hasAnswer(text: string): boolean {
  const last = text.slice(text.lastIndexOf('\n') + 1);
  return last === NO_LONGER_OPEN || /^(The countdown for this restart is over|You said (yes|no)|You cancelled|Not needed any more:|This machine is already being cared for\.|You answered: |Already answered in this conversation\.)/.test(last) || /: you said (yes|no)\.$/.test(last);
}
