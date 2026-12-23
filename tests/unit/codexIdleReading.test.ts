import { describe, expect, it } from 'vitest';
import type { CodexComposerFrame } from '../../src/core/CodexComposerAdapter.js';
import { codexComposerIdleReading } from '../../src/core/codexIdleReading.js';

const status = '  gpt-5.6-sol default · /tmp/project · Main';
const viewport = (lines: string[]) => `${lines.join('\n')}\n`;
const placeholder = `\x1b[1m›\x1b[0m \x1b[2mAsk Codex to do anything\x1b[0m`;

function frame(overrides: Partial<CodexComposerFrame> = {}): CodexComposerFrame {
  return {
    ansiViewport: viewport(['history', '', placeholder, '', status, '']),
    joinedViewport: viewport(['history', '', '› Ask Codex to do anything', '', status, '']),
    cursorX: 2, cursorY: 2, width: 80, height: 6,
    alternateOn: false, paneInMode: false, stableMetadata: true,
    ...overrides,
  };
}

describe('codexComposerIdleReading (CMT-3178)', () => {
  it('reads an empty prompt showing only the placeholder as idle, every time it is read', () => {
    for (let minute = 0; minute < 5; minute++) expect(codexComposerIdleReading(frame())).toBe('confirmed-idle');
  });

  it('reads typed text at the prompt as busy', () => {
    expect(codexComposerIdleReading(frame({
      ansiViewport: viewport(['history', '', '› exact draft', '', status, '']),
      joinedViewport: viewport(['history', '', '› exact draft', '', status, '']),
      cursorX: 13,
    }))).toBe('busy');
  });

  it('reads a turn in flight as busy', () => {
    expect(codexComposerIdleReading(frame({
      ansiViewport: viewport(['Working (2s • esc to interrupt)', '', placeholder, '', status, '']),
    }))).toBe('busy');
  });

  it('reads a frame it cannot trust as busy, and no frame as unconfirmed', () => {
    expect(codexComposerIdleReading(frame({ cursorX: 3 }))).toBe('busy');
    expect(codexComposerIdleReading(frame({ stableMetadata: false }))).toBe('busy');
    expect(codexComposerIdleReading(null)).toBe('unconfirmed');
  });

  // The bottom of a real empty Codex 0.177.3 screen, copied from tmux with its colours (2026-12-23).
  const RULE = '─'.repeat(200);
  const boxed = (above: string, over: Partial<CodexComposerFrame> = {}, prompt = '\x1b[1m\x1b[39m›\x1b[0m \x1b[2mAsk Codex to do anything\x1b[0m') => frame({
    ansiViewport: viewport(['', above, '', `\x1b[38;2;128;128;128m${RULE}`, prompt, `\x1b[38;2;128;128;128m${RULE}`,
      '\x1b[39m  \x1b[38;2;246;226;183mGPT-6.3-Astra default\x1b[39m · \x1b[38;2;171;223;167m/tmp/project\x1b[39m',
      '  \x1b[1m←\x1b[0m for agents · \x1b[1m?\x1b[0m for shortcuts']),
    joinedViewport: viewport(['', above, '', RULE, prompt.replace(/\x1b\[[\d;:]*m/g, ''), RULE,
      '  GPT-6.3-Astra default · /tmp/project', '  ← for agents · ? for shortcuts']),
    cursorX: 2, cursorY: 4, width: 200, height: 8, alternateOn: true, ...over,
  });

  it('reads the empty full-screen layout of Codex 0.177 as idle', () => {
    expect(codexComposerIdleReading(boxed('  done.'))).toBe('confirmed-idle');
  });

  it('reads the full-screen layout as busy during a turn, with a draft, or when it cannot be trusted', () => {
    expect(codexComposerIdleReading(boxed('• Working (4m 21s • esc to interrupt) · 1 background terminal running'))).toBe('busy');
    expect(codexComposerIdleReading(boxed('• Working (2m 03s • esc to interrupt)\n  └ npm run build', { cursorY: 5, height: 9 }))).toBe('busy');
    // Waiting messages whose "Working" line has scrolled off the top.
    for (const header of ['• Messages to be submitted after next tool call', '• Queued follow-up inputs']) {
      expect(codexComposerIdleReading(boxed(`${header}\n  ↳ check the build`, { cursorY: 5, height: 9 }))).toBe('busy');
    }
    expect(codexComposerIdleReading(boxed('  done.', { cursorX: 13 }, '\x1b[1m\x1b[39m›\x1b[0m exact draft'))).toBe('busy');
    expect(codexComposerIdleReading(boxed('  done.', {}, '\x1b[1m\x1b[39m›\x1b[0m exact draft'))).toBe('busy');
    expect(codexComposerIdleReading(boxed('  done.', { cursorX: 3 }))).toBe('busy');
    expect(codexComposerIdleReading(boxed('  done.', { paneInMode: true }))).toBe('busy');
    expect(codexComposerIdleReading(boxed('  done.', { stableMetadata: false }))).toBe('busy');
  });
});
