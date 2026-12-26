/**
 * Do two installed builds treat the inbound delivery records the same way?
 *
 * While live delivery records exist, an older build may only take over when the code that reads
 * and writes them is the same in both. This compares the built files themselves and trusts no
 * version number and no list of files: every built file that names the records, their store or
 * one of the few functions that type, order, close or clear a delivery takes part, so a new file
 * or a new use is found by itself.
 *
 * - A file named after them, or up to WHOLE_FILE_MAX_BYTES, is compared whole.
 * - In a larger file a mention inside a class brings its complete method, however long. A mention
 *   outside a class (the server start is one function of many thousand lines) brings the largest
 *   complete block around it of at most BLOCK_MAX_LINES lines, with every condition it stands
 *   under and in its order among the other mentions. Comment lines do not count there.
 * - A block counts as complete only when the JavaScript engine can compile it on its own (it is
 *   never run). A mention without such a block brings the whole file.
 *
 * Limit: outside a class an earlier exit from the same function does not count, and a helper that
 * names none of this is not seen. The store refuses an unknown state change itself (InboundDeliveryStore.transition).
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const RECORD_NAMES = /inboundDeliver|InboundDeliver|inbound-delivery\.sqlite|[pP]endingInject(?!ion)|pending-injects|trackedPhysicalEffect|TrackedPhysicalEffect|codexDeliveryObserver|CodexDeliveryObserver|performStuckInputKeyEffect|performTmuxInjectionEffect|closeQueuedAtSwitchOff|earlierSessionCloseout|preparedDeliveryOrder|hasEarlierDrainablePrepared|purgeDeadSessions/;
const WHOLE_FILE_MAX_BYTES = 40_000;
const BLOCK_MAX_LINES = 120;
const COMMENT_LINE = /^\s*(\/\/|\/\*|\*)/;
/** The compiler indents by four; a class member stands one step in. */
const STEP = 4;
const STATEMENT_HEAD = /^\s*(if|for|while|switch|catch|with|return|await|void|throw|const|let|var)\b/;
const IMPORT_LINE = /^(import|export) .*from '[^']+';$/;

const indentOf = (line: string): number => line.length - line.trimStart().length;

/** Compiles without running. Private names are declared around it, since a lone method uses its class's. */
function compiles(block: string, as: 'member' | 'code'): boolean {
  const privates = [...new Set(block.match(/#[A-Za-z_$][\w$]*/g) ?? [])].map((name) => `${name};`).join('');
  const body = block.replace(/\bimport\.meta\b/g, 'import_meta');
  const forms = as === 'member'
    ? [`(class{${privates}m(){return class extends Object{${body}\n}}})`]
    : [`(class{${privates}async m(){for(;;){${body}\n}}})`, `(class{${privates}async m(){return {${body}\n}}})`];
  return forms.some((source) => {
    try {
      new vm.Script(source);
      return true;
    } catch {
      return false; // @silent-fallback-ok: not a complete block; the caller takes a larger one or the whole file
    }
  });
}

/** The head of the block that line `at` opens, with the conditions before an else, catch or finally. */
function headOf(lines: readonly string[], at: number, body: number): string {
  let end = at;
  while (end + 1 < body && !/[{([]$/.test(lines[end])) end++;
  const head = lines.slice(at, end + 1).join('\n');
  if (!/^\s*(\}\s*)?(else|catch|finally)\b/.test(lines[at])) return head;
  let before = at - 1;
  while (before > 0 && (indentOf(lines[before]) !== indentOf(lines[at]) || !/^\s*(else|catch|finally|if|try)\b/.test(lines[before]))) before--;
  return `${headOf(lines, before, at)}\n${head}`;
}

/** The complete block that counts for the mention on line `at`, or null when none can be found. */
function completeBlock(lines: readonly string[], at: number): string | null {
  if (IMPORT_LINE.test(lines[at])) return lines[at];
  /** The last line of the block that a line with this indent opens: its closing line, or the line before the next one like it. */
  const lastOf = (after: number, indent: number): number => {
    let next = after + 1;
    while (next < lines.length && (!lines[next].trim() || indentOf(lines[next]) > indent)) next++;
    return next < lines.length && indentOf(lines[next]) === indent && /^\s*[)\]}]/.test(lines[next]) ? next : next - 1;
  };
  let from = at;
  let to = lastOf(at, indentOf(lines[at])); // the mention may open the block itself
  let found: string | null = null;
  const conditions: string[] = [];
  for (;;) {
    const indent = indentOf(lines[from]);
    if (indent === STEP && !STATEMENT_HEAD.test(lines[from])) {
      // A class member counts whole. One whose head runs over several lines closes later: take one closing line more at a time.
      for (let end = to, tries = 0; end < lines.length && tries < 50; end = lastOf(end + 1, indent), tries++) {
        const member = lines.slice(from, end + 1).join('\n');
        if (compiles(member, 'member')) return member;
      }
    }
    const block = lines.slice(from, to + 1).join('\n');
    if (to - from + 1 <= BLOCK_MAX_LINES && compiles(block, 'code')) found = block;
    if (indent === 0) return found === null ? null : [found, ...conditions].join('\n');
    let up = from - 1;
    while (up >= 0 && (!lines[up].trim() || indentOf(lines[up]) >= indent)) up--;
    if (up < 0 || indentOf(lines[up]) !== indent - STEP) return null; // text inside the code, not its own lines
    conditions.push(headOf(lines, up, from));
    from = up;
    to = lastOf(to, indentOf(lines[up]));
  }
}

/** The part of one built file that counts, or null when it names nothing of this. */
export function deliveryPartOf(file: string, text: string): string | null {
  if (RECORD_NAMES.test(path.basename(file))) return text;
  if (!RECORD_NAMES.test(text)) return null;
  if (Buffer.byteLength(text) <= WHOLE_FILE_MAX_BYTES) return text;
  const lines = text.split('\n');
  const blocks: string[] = [];
  const order: number[] = [];
  for (const [i, line] of lines.entries()) {
    if (!RECORD_NAMES.test(line) || COMMENT_LINE.test(line)) continue;
    const block = completeBlock(lines, i);
    if (block === null) return text;
    if (!blocks.includes(block)) blocks.push(block);
    order.push(blocks.indexOf(block));
  }
  return blocks.length > 0 ? [order.join(' '), ...blocks].join('\n\0\n') : null; // null: named in comments only
}

async function deliveryPartsOf(dist: string): Promise<Map<string, string>> {
  const parts = new Map<string, string>();
  for (const entry of await fs.promises.readdir(dist, { withFileTypes: true, recursive: true })) {
    if (!entry.name.endsWith('.js') || entry.isDirectory()) continue;
    const file = path.join(entry.parentPath, entry.name);
    const part = deliveryPartOf(file, await fs.promises.readFile(file, 'utf-8'));
    if (part !== null) parts.set(path.relative(dist, file), part);
  }
  return parts;
}

/**
 * null when both builds treat the records the same; otherwise one sentence naming the first file
 * that stands in the way. A build that cannot be read, or that names the records nowhere, never
 * counts as the same.
 */
export async function deliveryReadersDiffer(runningDist: string, olderDist: string): Promise<string | null> {
  let running: Map<string, string>;
  let older: Map<string, string>;
  try {
    [running, older] = await Promise.all([deliveryPartsOf(runningDist), deliveryPartsOf(olderDist)]);
  } catch (err) {
    // @silent-fallback-ok (fail-closed): what cannot be compared refuses, with the reason.
    return `the two builds could not be compared (${err instanceof Error ? err.message : String(err)})`;
  }
  if (running.size === 0 || older.size === 0) return 'no delivery code was found in one of the two builds';
  for (const file of [...new Set([...running.keys(), ...older.keys()])].sort()) {
    if (!older.has(file)) return `${file} handles delivery records only in the running build`;
    if (!running.has(file)) return `${file} handles delivery records only in the older build`;
    if (running.get(file) !== older.get(file)) return `${file} handles delivery records differently in the older build`;
  }
  return null;
}
