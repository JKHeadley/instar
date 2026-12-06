/**
 * S11 delivery matcher (docs/specs/project-momentum-s11-purpose-review.md §6 "The match, for both engines").
 */
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalizeEnvelope, envelopeHash, matchDelivery, matcherSupports } from '../../src/core/PurposeDeliveryMatcher.js';

const BRIEF = 'Purpose review brief\n\nThe purpose, in the owner’s words: keep every project moving toward what was asked.';

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'purpose-match-')); });

function claude(lines: Array<{ type: 'user' | 'assistant'; text: string }>): string {
  const f = path.join(dir, 'session.jsonl');
  fs.writeFileSync(f, lines.map((l) => JSON.stringify({ type: l.type, message: { role: l.type, content: l.type === 'user' ? l.text : [{ type: 'text', text: l.text }] } })).join('\n') + '\n');
  return f;
}
function codex(lines: Array<{ role: 'user' | 'assistant'; text: string }>): string {
  const f = path.join(dir, 'rollout.jsonl');
  fs.writeFileSync(f, [JSON.stringify({ type: 'session_meta', payload: { id: 'x' } }), ...lines.map((l) => JSON.stringify({ type: 'response_item', payload: { type: 'message', role: l.role, content: [{ type: l.role === 'user' ? 'input_text' : 'output_text', text: l.text }] } }))].join('\n') + '\n');
  return f;
}

describe('S11 delivery matcher', () => {
  it('normalizes paste markers, wrapping and NFC the same way on both sides', () => {
    expect(normalizeEnvelope(BRIEF)).toBe(normalizeEnvelope(BRIEF.replace(/ /g, '  ')));
    expect(envelopeHash('café')).toBe(envelopeHash('café'));
    expect(normalizeEnvelope(`\u001b[200~${BRIEF}\u001b[201~`)).toBe(normalizeEnvelope(BRIEF));
  });

  it('S11 case 58: a Claude Code delivery matches its transcript user message, wrapped or bracketed-paste; different text with the same start does not', () => {
    const h = envelopeHash(BRIEF);
    expect(matchDelivery({ framework: 'claude-code', transcriptPath: claude([{ type: 'user', text: BRIEF.replace(/ the /g, '\nthe ') }]), envelopeHash: h })).toBe('consumed');
    expect(matchDelivery({ framework: 'claude-code', transcriptPath: claude([{ type: 'user', text: `\u001b[200~${BRIEF}\u001b[201~` }]), envelopeHash: h })).toBe('consumed');
    expect(matchDelivery({ framework: 'claude-code', transcriptPath: claude([{ type: 'user', text: `${BRIEF} And also do something else.` }]), envelopeHash: h })).toBe('unseen');
    expect(matchDelivery({ framework: 'claude-code', transcriptPath: claude([{ type: 'user', text: BRIEF.slice(0, 30) }]), envelopeHash: h })).toBe('unseen');
  });

  it('S11 case 56/57: Codex rollout consumed, then responded on a later assistant turn, with no Stage B involved', () => {
    const h = envelopeHash(BRIEF);
    expect(matchDelivery({ framework: 'codex-cli', transcriptPath: codex([{ role: 'user', text: BRIEF }]), envelopeHash: h })).toBe('consumed');
    expect(matchDelivery({ framework: 'codex-cli', transcriptPath: codex([{ role: 'assistant', text: 'earlier' }, { role: 'user', text: BRIEF }, { role: 'assistant', text: 'on it' }]), envelopeHash: h })).toBe('responded');
    expect(matchDelivery({ framework: 'claude-code', transcriptPath: claude([{ type: 'user', text: BRIEF }, { type: 'assistant', text: 'ok' }]), envelopeHash: h })).toBe('responded');
  });

  it('an assistant turn BEFORE the matched message is not a reply', () => {
    const h = envelopeHash(BRIEF);
    expect(matchDelivery({ framework: 'claude-code', transcriptPath: claude([{ type: 'assistant', text: 'hi' }, { type: 'user', text: BRIEF }]), envelopeHash: h })).toBe('consumed');
  });

  it('a missing file is unreadable, and only Claude Code and Codex are supported', () => {
    expect(matchDelivery({ framework: 'claude-code', transcriptPath: path.join(dir, 'nope.jsonl'), envelopeHash: 'x' })).toBe('unreadable');
    expect(matchDelivery({ framework: 'claude-code', transcriptPath: null, envelopeHash: 'x' })).toBe('unreadable');
    expect(matcherSupports('claude-code')).toBe(true);
    expect(matcherSupports('codex-cli')).toBe(true);
    expect(matcherSupports('gemini-cli')).toBe(false);
  });
});
