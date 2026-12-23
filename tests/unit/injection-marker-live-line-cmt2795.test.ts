/**
 * CMT-2795: the submit check read a delivered Codex message as still waiting.
 * Agent messages open with a shared `━━━` banner, so the first-40-characters
 * marker was the banner itself, and Codex draws every sent message in its
 * history with the same `›` as its input line. The marker now skips the banner,
 * and only the live input line (the last prompt line) counts.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { SessionManager } from '../../src/core/SessionManager.js';
import { loadCapturedFixture } from '../helpers/loadCapturedFixture.js';

const BANNER = '━'.repeat(58);
const message = (id: string) => `${BANNER}\n[AGENT MESSAGE] from: echo/${id} | priority: high\ntype: handoff | id: ${id}\n${BANNER}\nBody`;
const isStuck = (pane: string, marker: string): boolean =>
  SessionManager.prototype.isMarkerStuckAtPrompt.call({} as SessionManager, pane, marker);

describe('injection marker', () => {
  it('skips a leading banner so the marker is the message text', () => {
    const marker = SessionManager.extractInjectionMarker(message('echo-chief-of-staff'))!;
    expect(marker.startsWith('[AGENT MESSAGE] from: echo/echo-chief')).toBe(true);
    expect(marker).not.toContain('━');
  });

  it('keeps plain text markers unchanged', () => {
    expect(SessionManager.extractInjectionMarker('  Are you there? This is a plain message.')).toBe('Are you there? This is a plain message.');
    expect(SessionManager.extractInjectionMarker(BANNER)).toBeNull();
  });
});

describe('live input line only', () => {
  it('a sent message shown in Codex history is not read as waiting', () => {
    const marker = SessionManager.extractInjectionMarker(message('echo-chief-of-staff'))!;
    const pane = [
      `› ${marker} and the rest`,
      '• Working on it.',
      '',
      '›  ',
      '  gpt-6 · 80% context left',
    ].join('\n');
    expect(isStuck(pane, marker)).toBe(false);
  });

  it('the same text on the live input line is read as waiting', () => {
    const marker = SessionManager.extractInjectionMarker(message('echo-chief-of-staff'))!;
    const pane = ['• Earlier output', '', `› ${marker} and the rest`, '  gpt-6 · 80% context left'].join('\n');
    expect(isStuck(pane, marker)).toBe(true);
  });

  it('a wrapped live input line whose text starts on the next row is still read as waiting', () => {
    const marker = 'A long message that wraps onto the next row of the box';
    const pane = ['output', '❯ ', `  ${marker}`].join('\n');
    expect(isStuck(pane, marker)).toBe(true);
  });

  it('a different message sharing only the banner is not mistaken for this one', () => {
    const mine = SessionManager.extractInjectionMarker(message('echo-chief-of-staff'))!;
    const other = SessionManager.extractInjectionMarker(message('echo-pipeline-strategy'))!;
    const pane = ['output', `› ${other}`].join('\n');
    expect(isStuck(pane, mine)).toBe(false);
  });
});

describe('real captured Codex pane', () => {
  const sm = Object.create(SessionManager.prototype) as SessionManager;
  const sentMessageOf = (pane: string) => {
    const lines = pane.split('\n');
    const sentAt = lines.findIndex((l) => l.startsWith('› ━'));
    // The message as it was typed: its history rows from the banner line down, prompt gutter removed.
    return { lines, sentAt, sent: lines.slice(sentAt, sentAt + 6).map((l) => l.slice(2)).join('\n') };
  };

  it('reads the REAL captured Codex pane: a sent message in history is not waiting', () => {
    const pane = loadCapturedFixture('codex-pane-sent-banner', 'history-and-live-input');
    const { lines, sentAt, sent } = sentMessageOf(pane);
    expect(sentAt).toBeGreaterThanOrEqual(0);
    const marker = SessionManager.extractInjectionMarker(sent)!;
    expect(marker).not.toContain('━');
    expect(sm.isMarkerStuckAtPrompt(pane, marker)).toBe(false);
    // The old banner marker matched the history line: the false "unsubmitted" of 5 Dec.
    const oldMarker = sent.replace(/^\s+/, '').slice(0, 40).trim();
    expect(lines[sentAt].includes(oldMarker)).toBe(true);
  });

  it('the same message on the live input line of that pane is read as waiting', () => {
    const pane = loadCapturedFixture('codex-pane-sent-banner', 'history-and-live-input');
    const { lines, sent } = sentMessageOf(pane);
    const marker = SessionManager.extractInjectionMarker(sent)!;
    const live = lines.map((l) => (l.startsWith('› Ask Codex to do anything') ? `› ${marker}` : l)).join('\n');
    expect(sm.isMarkerStuckAtPrompt(live, marker)).toBe(true);
  });
});

describe('live input: prompt lines start with the prompt character; a multi-line draft is one run', () => {
  const marker = 'Please check the transcript quoted below';
  it('a sent message drawn in history with the banner stays not stuck', () => {
    const pane = ['› ' + '━'.repeat(40), '  [AGENT MESSAGE] from: echo/x', '', '• Done.', '', '› Ask Codex to do anything', '  gpt-6 · 80% context left'].join('\n');
    expect(isStuck(pane, SessionManager.extractInjectionMarker('━'.repeat(40) + '\n[AGENT MESSAGE] from: echo/x')!)).toBe(false);
  });
  it('a stuck multi-line draft whose later line quotes a prompt still reads stuck', () => {
    const pane = ['• Earlier output', '', `› ${marker}`, '  the session said:', '  › run the tests', '  ❯ and then this', '', '  gpt-6 · 80% context left'].join('\n');
    expect(isStuck(pane, marker)).toBe(true);
  });
  it('the plain stuck case', () => {
    expect(isStuck(['• Earlier output', '', `› ${marker}`].join('\n'), marker)).toBe(true);
  });
  it('a prompt character in the middle of an output line is not a prompt line', () => {
    expect(isStuck(['• Earlier output', `the arrow › then ${marker}`, '', '› '].join('\n'), marker)).toBe(false);
  });
});

describe('real captured Antigravity panes: a sent message and the input box carry the same `>`', () => {
  const screen = (name: string): string => fs.readFileSync(`tests/fixtures/antigravity-cli/tui/${name}.txt`, 'utf8');
  const marker = SessionManager.extractInjectionMarker('Reply with exactly the word PONG and nothing else.')!;
  it('a message that was sent and is being answered is not waiting', () => {
    expect(screen('busy-generating')).toContain(`> ${marker}`);
    expect(isStuck(screen('busy-generating'), marker)).toBe(false);
  });
  it('a message that is still in the input box is waiting', () => {
    expect(isStuck(screen('typed-not-submitted'), marker)).toBe(true);
  });
  it('the same text sent before does not hide the one that is waiting', () => {
    const lines = screen('busy-generating').split('\n');
    const box = lines.map((l) => /^>\s*$/.test(l)).lastIndexOf(true);
    expect(box).toBeGreaterThan(0);
    lines[box] = `> ${marker}`;
    expect(isStuck(lines.join('\n'), marker)).toBe(true);
  });
  it('a message waiting in the Pi input box stays waiting below quoted history', () => {
    const rule = '─'.repeat(60);
    const pane = [`> ${marker}`, '> another quoted line', '', rule, marker, rule, 'pi footer'].join('\n');
    expect(isStuck(pane, marker)).toBe(true);
  });
});
