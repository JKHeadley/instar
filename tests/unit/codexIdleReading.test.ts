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
});
