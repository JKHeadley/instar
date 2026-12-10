// safe-git-allow: test file — no filesystem writes.
/**
 * Section 3 of docs/specs/pr-description-route.md: the pieces of the pull request description
 * diff card. Shape checks, the exact-bytes hash, how every line and character is shown (terminators,
 * controls and separators as codes, trailing whitespace named, the card's own marks escaped), the line
 * diff with shrinking context, the character-level diff for long lines, lossless wrapping, the card
 * limits with a refusal that says how much fit, and the live read's outcomes.
 */
import { describe, expect, it } from 'vitest';
import { deriveEffect } from '../../src/data/effect-kinds.js';
import {
  bodyOnlyUpdate, bodySha, descriptionTarget, diffCardFits, diffCardHeader, diffEntries, escapedTitle, fitDiffCard, readLivePullRequest,
  tooLargeChangeMessage, checkWriteAccess, fullDiffCardEntries, fullDiffMarkdown, DIFF_CARD_FOOTER, DIFF_WRAP_CHARS, LINE_ENDINGS_TO_CRLF, LINE_ENDINGS_TO_LF, MAX_DIFF_CARD_ENTRIES,
} from '../../src/core/trustJourney/prDescriptionDiff.js';
import { summarizeChange, splitRecordEncodedBytes, splitRecordFits } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { TRUST_GRANT_RECORD_KIND } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { REPLICATED_RECORD_MAX_ENTRY_BYTES } from '../../src/core/CoherenceJournal.js';
import { proofSubject } from '../../src/core/trustJourney/AccountPathService.js';

const TOOL = 'mcp__codex_apps__github_update_pull_request';
const BS = String.fromCharCode(92);
const code = (hex: string) => `${BS}u${hex}`;
const ch = (cp: number) => String.fromCodePoint(cp);
const input = (extra: Record<string, unknown> = {}) => ({ repository_full_name: 'JKHeadley/instar', pr_number: 12, body: 'new', ...extra });
const texts = (oldBody: string, newBody: string, context = 3) => diffEntries(oldBody, newBody, context).map((e) => e.text);

describe('shape', () => {
  it('bodyOnlyUpdate accepts exactly the three keys, in either tool spelling', () => {
    for (const tool of [TOOL, 'mcp__codex_apps__github__update_pull_request']) {
      expect(bodyOnlyUpdate(deriveEffect(tool, input()), input())).toEqual({ repository: 'JKHeadley/instar', prNumber: 12, body: 'new' });
    }
  });

  it('bodyOnlyUpdate refuses any other key, including one holding null, and other tools', () => {
    expect(bodyOnlyUpdate(deriveEffect(TOOL, input({ title: 'x' })), input({ title: 'x' }))).toBeNull();
    expect(bodyOnlyUpdate(deriveEffect(TOOL, input({ state: null })), input({ state: null }))).toBeNull();
    expect(bodyOnlyUpdate(deriveEffect('mcp__codex_apps__github_merge_pull_request', input()), input())).toBeNull();
    expect(bodyOnlyUpdate(deriveEffect('mcp__other__github_update_pull_request', input()), input())).toBeNull();
    const big = input({ body: 'x'.repeat(65_537) });
    expect(bodyOnlyUpdate(deriveEffect(TOOL, big), big)).toBeNull();
  });

  it('descriptionTarget accepts a body with other keys (a small edit), but needs a body', () => {
    expect(descriptionTarget(deriveEffect(TOOL, input({ title: 'x' })), input({ title: 'x' }))).toMatchObject({ prNumber: 12, body: 'new' });
    const { body: _b, ...noBody } = input();
    expect(descriptionTarget(deriveEffect(TOOL, noBody), noBody)).toBeNull();
  });

  it('bodySha hashes exact bytes', () => {
    expect(bodySha('a\r\nb')).not.toBe(bodySha('a\nb'));
    expect(bodySha('a ')).not.toBe(bodySha('a'));
  });
});

describe('showing text', () => {
  it('shows every control, format, line and paragraph separator code point as a code', () => {
    const line = ['a', ch(0x202e), 'b', ch(0x200b), 'c', ch(0x2028), 'd', ch(0xfeff), 'e', ch(0x1b), 'f', ch(0x85), 'g', ch(0x61c), 'h', ch(0xad), 'i', ch(0x0d), 'j'].join('');
    expect(texts('', line)).toEqual([`+ a${code('202e')}b${code('200b')}c${code('2028')}d${code('feff')}e${code('001b')}f${code('0085')}g${code('061c')}h${code('00ad')}i${code('000d')}j`]);
  });

  it('shows an astral format character with braces, and keeps an ordinary emoji whole', () => {
    expect(texts('', `x${ch(0xe0001)}y`)).toEqual([`+ x${BS}u{e0001}y`]);
    expect(texts('', 'party 🎉')).toEqual(['+ party 🎉']);
  });

  it('escapes the card marks and a backslash, so body text cannot imitate them', () => {
    expect(texts('', `${BS} ⟨space⟩ … ↪`)).toEqual([`+ ${BS}${BS} ${code('27e8')}space⟩ ${code('2026')} ${code('21aa')}`]);
  });

  it('names trailing spaces, tabs and a final carriage return', () => {
    expect(texts('', 'end  ')).toEqual(['+ end⟨space⟩⟨space⟩']);
    expect(texts('', 'end\t')).toEqual(['+ end⟨tab⟩']);
    expect(texts('', 'end \r')).toEqual(['+ end⟨space⟩⟨CR⟩']);
  });

  it('escapes the title like the diff', () => {
    expect(escapedTitle(`Fix ${ch(0x202e)}it`)).toBe(`Fix ${code('202e')}it`);
    expect(diffCardHeader(12, 'T', 'JKHeadley/instar')).toBe('Change the description of pull request #12, "T", in JKHeadley/instar');
  });
});

describe('line endings', () => {
  it('a uniform CRLF to LF change is one fixed entry', () => {
    expect(texts('a\r\nb\r\n', 'a\nb\n')).toEqual([LINE_ENDINGS_TO_LF]);
    expect(texts('a\nb\n', 'a\r\nb\r\n')).toEqual([LINE_ENDINGS_TO_CRLF]);
  });

  it('a uniform change plus an edit shows both', () => {
    const out = texts('a\r\nb\r\n', 'a\nc\n');
    expect(out[0]).toBe(LINE_ENDINGS_TO_LF);
    expect(out).toContain('- b');
    expect(out).toContain('+ c');
  });

  it('a mixed change shows each changed terminator', () => {
    const out = texts('a\r\nb\r\nc\n', 'a\r\nb\nc\n');
    expect(out).toContain('- b⟨CRLF⟩');
    expect(out).toContain('+ b⟨LF⟩');
  });

  it('a body with only LF endings shows no terminator marks', () => {
    expect(texts('a\nb\n', 'a\nc\n')).toEqual(['  a', '- b', '+ c']);
  });
});

describe('the line diff', () => {
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join('\n');

  it('shows every changed line with three lines of context and counts the rest', () => {
    const old = lines(20);
    const next = old.replace('line 10', 'changed 10');
    expect(texts(old, next)).toEqual([
      '… 6 unchanged lines …', '  line 7', '  line 8', '  line 9', '- line 10', '+ changed 10',
      '  line 11', '  line 12', '  line 13', '… 7 unchanged lines …',
    ]);
  });

  it('shrinks the context on request', () => {
    const next = lines(20).replace('line 10', 'changed 10');
    expect(texts(lines(20), next, 1)).toEqual(['… 8 unchanged lines …', '  line 9', '- line 10', '+ changed 10', '  line 11', '… 9 unchanged lines …']);
    expect(texts(lines(20), next, 0)).toEqual(['… 9 unchanged lines …', '- line 10', '+ changed 10', '… 10 unchanged lines …']);
  });

  it('says so when nothing changes', () => {
    expect(texts('same', 'same')).toEqual(['(The new description is the same as the current one.)']);
  });

  it('wraps a long added line without losing a character', () => {
    const long = 'x'.repeat(DIFF_WRAP_CHARS * 2 + 5);
    const out = texts('', long);
    expect(out[0].startsWith('+ ')).toBe(true);
    expect(out.slice(1).every((e) => e.startsWith('↪ '))).toBe(true);
    expect(out.map((e) => e.slice(2)).join('')).toBe(long);
  });

  it('never splits an escape code when wrapping', () => {
    const line = 'y'.repeat(DIFF_WRAP_CHARS - 2) + ch(0x202e) + 'z';
    const out = texts('', line);
    expect(out).toEqual([`+ ${'y'.repeat(DIFF_WRAP_CHARS - 2)}`, `↪ ${code('202e')}z`]);
  });
});

describe('long changed lines', () => {
  it('shows a one-character change inside a long line as a short character-level diff', () => {
    const before = 'a'.repeat(3000) + 'X' + 'b'.repeat(3000);
    const after = 'a'.repeat(3000) + 'Y' + 'b'.repeat(3000);
    expect(texts(before, after)).toEqual([
      '… 2,960 unchanged characters …', `  ${'a'.repeat(40)}`, '- X', '+ Y', `  ${'b'.repeat(40)}`, '… 2,960 unchanged characters …',
    ]);
  });

  it('shows a changed span longer than one entry in full, wrapped', () => {
    const before = 'a'.repeat(500) + 'b'.repeat(500);
    const after = 'a'.repeat(500) + 'c'.repeat(800);
    const out = texts(before, after);
    const removed = out.filter((e) => e.startsWith('- ') || (e.startsWith('↪ ') && e.includes('b'))).map((e) => e.slice(2)).join('');
    expect(removed).toBe('b'.repeat(500));
    expect(out.join('')).toContain('c'.repeat(380));
  });
});

describe('the card and its limits', () => {
  const change = (entries: string[]) => ({ kind: 'pr-description-diff' as const, actionIdentity: 'id', toolName: TOOL, effectKind: 'codex_apps.modify',
    repository: 'JKHeadley/instar', prNumber: 12, title: escapedTitle(`Fix ${ch(0x202e)}it`), oldBodySha: 'a'.repeat(64), newBodySha: 'b'.repeat(64), entries });

  it('is the header, the stored entries, then the fixed footer', () => {
    const summary = summarizeChange(change(['- old', '+ new']));
    expect(summary).toEqual([`Change the description of pull request #12, "Fix ${code('202e')}it", in JKHeadley/instar`, '- old', '+ new', DIFF_CARD_FOOTER]);
  });

  it('binds exactly the entries, the escaped title, the identity and both hashes', () => {
    const c = change(['- old', '+ new']);
    expect(proofSubject(c)).toEqual({ kind: 'pr-description-diff', entries: c.entries, title: c.title, actionIdentity: 'id', oldBodySha: c.oldBodySha, newBodySha: c.newBodySha });
    expect(proofSubject({ ...c, title: 'Other' })).not.toEqual(proofSubject(c));
  });

  it('fits within 40 entries in total, 3,000 characters and 400 characters an entry', () => {
    expect(diffCardFits(summarizeChange(change(Array(MAX_DIFF_CARD_ENTRIES - 2).fill('+ x'))), 3000)).toBe(true);
    expect(diffCardFits(summarizeChange(change(Array(MAX_DIFF_CARD_ENTRIES - 1).fill('+ x'))), 3000)).toBe(false);
    expect(diffCardFits(summarizeChange(change(Array(10).fill(`+ ${'y'.repeat(380)}`))), 3000)).toBe(false);
    expect(diffCardFits(['x'.repeat(401)], 3000)).toBe(false);
  });

  it('uses the most context that fits', () => {
    const old = Array.from({ length: 60 }, (_, i) => `line ${i + 1}`).join('\n');
    // Seven separate changes: with three lines of context the card is too long; with one it fits.
    let next = old;
    for (const n of [5, 13, 21, 29, 37, 45, 53]) next = next.replace(`line ${n}\n`, `edited ${n}\n`);
    const header = diffCardHeader(12, 'T', 'JKHeadley/instar');
    const fit = fitDiffCard(old, next, header, 3000);
    expect(fit.ok).toBe(true);
    if (fit.ok) expect(fit.entries).toEqual(texts(old, next, 1));
    expect(diffCardFits([header, ...texts(old, next, 3), DIFF_CARD_FOOTER], 3000)).toBe(false);
  });

  it('a change that cannot fit says how much did', () => {
    const old = Array.from({ length: 60 }, (_, i) => `line ${i + 1}`).join('\n');
    const next = old.split('\n').map((l) => `${l} rewritten`).join('\n');
    const fit = fitDiffCard(old, next, diffCardHeader(12, 'T', 'JKHeadley/instar'), 3000);
    expect(fit.ok).toBe(false);
    if (!fit.ok) {
      expect(fit.fitEntries).toBe(38);
      expect(fit.totalEntries).toBe(120);
      expect(tooLargeChangeMessage(fit)).toContain('38 of the 120 diff entries fit');
      expect(tooLargeChangeMessage(fit)).toContain(`up to line ${fit.throughOldLine} of the current description`);
    }
  });

  it('I: the refusal names the server-carried split route and the full-diff card, each still owner-approved', () => {
    const msg = tooLargeChangeMessage({ fitEntries: 3, totalEntries: 90, throughOldLine: 12 });
    expect(msg).toContain('POST /github/pr-description/split');
    expect(msg).toContain('the next card is proposed only after the previous part has read back as landed');
    expect(msg).toContain('full-diff card');
    expect(msg).toContain("still needs the owner's approval");
    // Never a route that edits GitHub outside the approval path.
    expect(msg).not.toMatch(/edit (it )?(directly )?on GitHub|owner edits/i);
    expect(DIFF_CARD_FOOTER).toBe('It approves this one change only; the next change asks again.');
  });
});

describe('checkWriteAccess (section 6: write permission, not just read)', () => {
  const respond = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  it('requires permissions.push: true; a readable repository without push is no-write-access', async () => {
    expect(await checkWriteAccess('o/r', 'tok', 1000, respond(200, { permissions: { push: true } }))).toEqual({ ok: true });
    expect(await checkWriteAccess('o/r', 'tok', 1000, respond(200, { permissions: { push: false, pull: true } }))).toEqual({ ok: false, why: 'no-write-access' });
    expect(await checkWriteAccess('o/r', 'tok', 1000, respond(200, {}))).toEqual({ ok: false, why: 'no-write-access' });
  });
  it('no token, a 403/404 and a server error are told apart', async () => {
    expect(await checkWriteAccess('o/r', null, 1000, respond(200, { permissions: { push: true } }))).toEqual({ ok: false, why: 'no-credential' });
    expect(await checkWriteAccess('o/r', 'tok', 1000, respond(404, {}))).toEqual({ ok: false, why: 'no-access' });
    expect(await checkWriteAccess('o/r', 'tok', 1000, respond(500, {}))).toEqual({ ok: false, why: 'failed' });
  });
});

describe('readLivePullRequest', () => {
  const respond = (status: number, body: unknown, headers: Record<string, string> = {}) =>
    (async () => new Response(JSON.stringify(body), { status, headers })) as unknown as typeof fetch;

  it('reads the title and body (a null body is empty)', async () => {
    expect(await readLivePullRequest('JKHeadley/instar', 12, 't', 1000, respond(200, { title: 'T', body: 'B', state: 'open' }))).toEqual({ ok: true, pr: { title: 'T', body: 'B', state: 'open' } });
    expect(await readLivePullRequest('JKHeadley/instar', 12, 't', 1000, respond(200, { title: 'T', body: null, state: 'open' }))).toEqual({ ok: true, pr: { title: 'T', body: '', state: 'open' } });
  });

  it('names a missing credential and one that cannot see the repository', async () => {
    expect(await readLivePullRequest('JKHeadley/instar', 12, null, 1000, respond(200, {}))).toEqual({ ok: false, why: 'no-credential' });
    expect(await readLivePullRequest('JKHeadley/instar', 12, 't', 1000, respond(404, {}))).toEqual({ ok: false, why: 'no-access' });
    expect(await readLivePullRequest('JKHeadley/instar', 12, 't', 1000, respond(403, {}))).toEqual({ ok: false, why: 'no-access' });
  });

  it('treats a rate limit and a server error as a failed read, with Retry-After', async () => {
    expect(await readLivePullRequest('JKHeadley/instar', 12, 't', 1000, respond(403, {}, { 'retry-after': '30' }))).toEqual({ ok: false, why: 'failed', rateLimited: true, retryAfterMs: 30_000 }); // decision 6: a rate limit is marked, so the reader halves its concurrency
    expect(await readLivePullRequest('JKHeadley/instar', 12, 't', 1000, respond(502, {}))).toEqual({ ok: false, why: 'failed' });
  });

  it('gives up at the deadline', async () => {
    const slow = ((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    })) as unknown as typeof fetch;
    expect(await readLivePullRequest('JKHeadley/instar', 12, 't', 50, slow)).toEqual({ ok: false, why: 'failed' });
    expect(await readLivePullRequest('JKHeadley/instar', 12, 't', 0, respond(200, {}))).toEqual({ ok: false, why: 'failed' });
  });
});

describe('review fixes: escaping and the title', () => {
  it('shows look-alike spaces, private-use code points and Hangul fillers as codes', () => {
    for (const cp of [0xa0, 0x2007, 0x202f, 0xe000, 0xf8ff, 0x115f, 0x1160, 0x3164, 0xffa0]) {
      const [entry] = texts('a', `a${ch(cp)}b`).filter((t) => t.startsWith('+ '));
      expect(entry, cp.toString(16)).toContain(code(cp.toString(16).padStart(4, '0')));
      expect(entry).not.toContain(ch(cp));
    }
    expect(texts('a', `a${ch(0xf0000)}`).join('\n')).toContain(`${BS}u{f0000}`);
  });

  it('shows a double quote in the title as a code, since the header quotes the title', () => {
    expect(diffCardHeader(3, 'Say "hi"', 'o/r')).toBe(`Change the description of pull request #3, "Say ${code('0022')}hi${code('0022')}", in o/r`);
  });

  it('cuts a very long title, marks the cut and binds it to the full title hash', () => {
    const long = 'T'.repeat(500);
    const t = escapedTitle(long);
    expect(t.startsWith('T'.repeat(120))).toBe(true);
    expect(t).toBe(`${'T'.repeat(120)}…⟨title cut, sha256 ${bodySha(long).slice(0, 16)}⟩`);
    expect(escapedTitle(`${'T'.repeat(500)}x`)).not.toBe(t);
    // A long title no longer makes a small change too large for one card.
    expect(fitDiffCard('a\nb', 'a\nc', diffCardHeader(1, long, 'o/r'), 3000).ok).toBe(true);
  });
});

describe('I: the full-diff card', () => {
  it('the private view carries every diff entry and both hashes; the card lines carry the link and the new body sha', () => {
    const old = Array.from({ length: 80 }, (_, i) => `line ${i}`).join('\n');
    const next = Array.from({ length: 80 }, (_, i) => `line ${i} changed`).join('\n');
    const md = fullDiffMarkdown(old, next, 'Change the description of pull request #4');
    for (let i = 0; i < 80; i++) expect(md).toContain(`+ line ${i} changed`);
    expect(md).toContain(bodySha(old)); expect(md).toContain(bodySha(next));
    const lines = fullDiffCardEntries(160, bodySha(next), 'https://agent.example/view/v1');
    expect(lines.join('\n')).toContain('https://agent.example/view/v1');
    expect(lines.join('\n')).toContain(bodySha(next));
    expect(lines.length).toBeLessThanOrEqual(40);
  });
});

describe('round 6: the split record is measured on its real encoded size against the journal limit', () => {
  const rec = (n: number) => ({ splitId: 'split-x', toolName: 't', repository: 'o/r', prNumber: 1, oldBodySha: '0'.repeat(64), parts: ['a'.repeat(n), 'b'] });
  it('the measure is the exact journal line (round 7: no fixed envelope allowance), so escaping counts', () => {
    const plain = splitRecordEncodedBytes(rec(10), 'k');
    // Round 7 replaced the fixed envelope allowance with the exact line the journal writes, every number at its widest.
    const ts = new Date(0).toISOString(); const wide = 'm'.repeat(64); const max = Number.MAX_SAFE_INTEGER;
    const data = { minReader: 1, ...rec(10), recordType: 'pr-description-split', at: ts, recordKey: 'k', hlc: { physical: max, logical: max, node: wide }, op: 'put', origin: wide };
    expect(plain).toBe(Buffer.byteLength(JSON.stringify({ seq: max, ts, machine: wide, kind: TRUST_GRANT_RECORD_KIND, data }), 'utf8'));
    // This machine's own id is measured when given (three uses of it in the line).
    expect(splitRecordEncodedBytes(rec(10), 'k', 'm1')).toBe(plain - 3 * (64 - 2));
    const quoted = { ...rec(10), parts: ['"'.repeat(10), 'b'] };
    expect(splitRecordEncodedBytes(quoted, 'k')).toBe(plain + 10); // each quote encodes as two bytes
  });
  it('a record just over the old 72,000-byte rule fits; one over the journal limit does not', () => {
    expect(splitRecordFits(rec(73_000), 'k')).toBe(true);
    expect(splitRecordFits(rec(REPLICATED_RECORD_MAX_ENTRY_BYTES), 'k')).toBe(false);
  });
  it('the boundary sits exactly at the limit', () => {
    const base = splitRecordEncodedBytes(rec(0), 'k');
    const room = REPLICATED_RECORD_MAX_ENTRY_BYTES - base;
    expect(splitRecordFits(rec(room), 'k')).toBe(true);
    expect(splitRecordFits(rec(room + 1), 'k')).toBe(false);
  });
});
