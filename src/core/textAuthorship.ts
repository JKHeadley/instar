/**
 * Who wrote the text a prompt carries (antigravity round-7 D30): the verified
 * owner, this agent itself, or both. Callsite CODE uses this to set
 * `attribution.authorship`; the internal Gemini door accepts only such text.
 *
 * A conversation row counts as the owner's only through isOwnersOwnWords (never
 * forwarded, never a team member, the verified owner's id or the owner's app).
 * An agent row (fromUser false) is the agent's own text. Any other row (a
 * member, a third party, an unverified sender) makes the whole set unknown:
 * undefined, so the caller leaves the field unset and the door is closed.
 *
 * Round-8 D75: the owner-side class is the owner's messages plus the agent's
 * replies in a conversation whose ONLY human is the owner, with no quoted or
 * fetched content. A row marked `quotedOrFetched`, or carrying a quote block
 * (a line starting with `>`), counts as outside text.
 */
import { isOwnersOwnWords, type MaybeOwnerWords } from './ownerWords.js';

export type TextAuthorship = 'owner' | 'agent' | 'owner-and-agent';

export type AuthoredRow = MaybeOwnerWords & { text?: string; quotedOrFetched?: boolean };

/** D75: quoted or fetched content inside a row makes it outside text. */
export function carriesQuotedOrFetched(r: { text?: string; quotedOrFetched?: boolean }): boolean {
  return r.quotedOrFetched === true || (typeof r.text === 'string' && /^\s*>/m.test(r.text));
}

export function authorshipOfRows(rows: ReadonlyArray<AuthoredRow>, ownerUserId: number | undefined): TextAuthorship | undefined {
  let owner = false;
  let agent = false;
  for (const r of rows) {
    if (carriesQuotedOrFetched(r)) return undefined;
    if (r.fromUser !== true) { agent = true; continue; }
    if (!isOwnersOwnWords(r, ownerUserId)) return undefined;
    owner = true;
  }
  if (owner && agent) return 'owner-and-agent';
  if (owner) return 'owner';
  return 'agent'; // no people's rows at all: only the agent's own text
}

/** The same read with the owner id from a callback; an unreadable owner or row means an unknown author. */
export function authorshipOfRowsWithOwner(rows: ReadonlyArray<AuthoredRow>, ownerUserId: () => number | undefined): TextAuthorship | undefined {
  try { return authorshipOfRows(rows, ownerUserId()); } catch { return undefined; /* @silent-fallback-ok — unknown author, the stricter reading */ }
}

/**
 * Round-9 P15: for an AGENT REPLY, any third-party or tool-fetched content in
 * that turn sends the reply to the deterministic floor. A turn counts as clean
 * ('none') only when code can attest it: the turn made no tool call that brings
 * text in. Tools that only write (Edit, Write, TodoWrite, the reply script's own
 * send) bring nothing in; every other tool (Read, Bash, Grep, WebFetch, any MCP
 * or browser tool, a subagent) may carry outside text, so it is 'present'. An
 * unread turn is 'unknown', which is treated like 'present'.
 */
export type TurnOutsideContent = 'none' | 'present' | 'unknown';
const WRITE_ONLY_TOOLS: ReadonlySet<string> = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'TodoWrite']);
export function turnOutsideContentFromToolNames(toolNames: ReadonlyArray<string> | null | undefined): TurnOutsideContent {
  if (!Array.isArray(toolNames)) return 'unknown';
  return toolNames.every((n) => WRITE_ONLY_TOOLS.has(n)) ? 'none' : 'present';
}

/**
 * A17 (round-9 P15): the tool names the session used since its last inbound user message,
 * read from a Claude Code JSONL transcript tail. A user row that carries only tool results is
 * not an inbound message. null = the transcript's shape is not one this reader knows (the
 * caller's attestation is then 'unknown').
 */
export function toolNamesSinceLastUserTurn(jsonlTail: string): string[] | null {
  const lines = jsonlTail.split('\n');
  const names: string[] = [];
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!.trim();
    if (!line) continue;
    let row: { type?: unknown; message?: { content?: unknown } };
    try { row = JSON.parse(line); } catch { continue; } // @silent-fallback-ok — a torn first line of the tail
    if (row.type === 'assistant') {
      const c = row.message?.content;
      if (Array.isArray(c)) for (const b of c) if (b && typeof b === 'object' && (b as { type?: unknown }).type === 'tool_use' && typeof (b as { name?: unknown }).name === 'string') names.push((b as { name: string }).name);
    } else if (row.type === 'user') {
      const c = row.message?.content;
      const onlyToolResults = Array.isArray(c) && c.length > 0 && c.every((b) => b && typeof b === 'object' && (b as { type?: unknown }).type === 'tool_result');
      if (!onlyToolResults) return names;
    }
  }
  // No inbound user message within the tail: the turn's start is not visible.
  return null;
}
