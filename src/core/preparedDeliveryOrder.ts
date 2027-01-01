/**
 * Conversation order for durable Codex deliveries when a pane is busy (CMT-2537).
 *
 * When a pane is mid-submit, a new tracked delivery is left `prepared` for the
 * prepared-FIFO drain instead of being dispatched now. A LATER delivery of the
 * same conversation must then also wait, or it would overtake the older one the
 * moment the pane frees. This decides that from the rows the drain itself would
 * still dispatch (`InboundDeliveryStore.dispatchablePrepared`): an older row for
 * the same pane, owner machine and owner epoch. A row the drain can no longer
 * dispatch (gone pane, stale owner) never blocks a newer one.
 *
 * Kept outside InboundDeliveryStore on purpose: the store is part of the
 * Stage-B certified set, and this rule is SessionManager's dispatch policy.
 */

export interface PreparedRowShape {
  conversationId: string;
  deliveryId: string;
  ordinal: number;
  incarnation: string;
  framework: string;
  ownerMachineId: string;
  ownerEpoch: number;
}

export function hasEarlierDrainablePrepared(
  me: PreparedRowShape,
  drainable: ReadonlyArray<PreparedRowShape>,
): boolean {
  return drainable.some((row) => row.conversationId === me.conversationId
    && row.deliveryId !== me.deliveryId
    && row.ordinal < me.ordinal
    && row.incarnation === me.incarnation
    && row.framework === me.framework
    && row.ownerMachineId === me.ownerMachineId
    && row.ownerEpoch === me.ownerEpoch);
}

/** Of the places one conversation has for unfinished messages, these stay free for people. */
export const PLACES_KEPT_FOR_PEOPLE = 3;

/** So long after the typing, an empty input line means that Codex took the text. */
export const SETTLED_AFTER_MS = 2_000;

/** A typed row's `observationDeadline` lies this long after its typing (`OBSERVATION_WINDOW_MS` of the store). */
export const TIME_TO_BE_SEEN_MS = 15 * 60_000;

/**
 * True for a message a person wrote. The server itself puts the mark of the channel in front of it
 * (`buildInjectionTag`, `appInjectionTag`, the Slack prefix), so only the very first characters count:
 * a letter that quotes such a mark further down, a brief of the system and a message that an agent
 * signed are not a person's.
 */
export function isPersonsMessage(envelope: string): boolean {
  const mark = /^\[(telegram|slack|app|whatsapp|imessage):[^\n]*/.exec(envelope)?.[0];
  return mark !== undefined && !/^\[app:\d+ "[^"\n]*" system:/.test(mark)
    && !/^\[telegram:\d+ (?:"[^"\n]*"|\([^)\n]*\)) from agent [\w-]+ \(signed\)/.test(mark);
}

/** What stands in the input line of a Codex session, without its spaces. `empty`: nothing, or Codex's own dim hint. */
export interface CodexInputLine { text: string; empty: boolean }

/**
 * Reads the input line from a screen captured with its colours (Codex 0.180 draws it between two rules).
 * Null when there is none: a choice, a question of Codex or an unknown layout.
 */
export function codexInputLine(ansiScreen: string): CodexInputLine | null {
  const rows = ansiScreen.replace(/\r/g, '').split('\n');
  const plain = rows.map((row) => row.replace(/\x1b\[[0-9;:?>]*[ -/]*[@-~]/g, '').trimEnd());
  const isRule = (row: string): boolean => /^─{20,}$/.test(row);
  const rules = plain.flatMap((row, n) => (isRule(row) ? [n] : []));
  if (rules.length < 2) return null;
  const [top, bottom] = rules.slice(-2);
  if (bottom - top < 2) return null;
  const inner = plain.slice(top + 1, bottom);
  // A text longer than the box shows its end, without the prompt sign.
  if (!inner.every((row, n) => row === '' || row.startsWith('  ') || (n === 0 && /^›(?: |$)/.test(row)))) return null;
  const text = inner.map((row, n) => (n === 0 && row.startsWith('›') ? row.slice(1) : row)).join('').replace(/\s+/g, '');
  const hint = /›(?:\x1b\[[0-9;:]*m| )*?\x1b\[(?:[01];)?2(?:;[0-9;:]*)?m/.test(rows[top + 1]);
  return { text, empty: inner[0].startsWith('›') && (text === '' || hint) };
}

/** The visible end of a long text must be at least so long to be taken for ours. */
const LONG_ENOUGH = 200;

/** Whether our typed text stands there: `whole` when nothing else does, `part` when somebody wrote beside it. */
export function ownTextInLine(line: CodexInputLine | null, typed: string): 'whole' | 'part' | null {
  if (!line || line.empty) return null;
  const own = typed.replace(/\s+/g, '');
  if (!own) return null;
  if (line.text === own || (line.text.length >= LONG_ENOUGH && own.endsWith(line.text))) return 'whole';
  // Codex shows a long paste as one block with the number of its characters.
  const block = `[PastedContent${[...typed.replace(/\r\n?/g, '\n')].length}chars]`;
  if (line.text === block) return 'whole';
  return line.text.includes(own) || line.text.includes(block) ? 'part' : null;
}
