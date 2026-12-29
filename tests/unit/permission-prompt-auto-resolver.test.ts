/**
 * PermissionPromptAutoResolver: sees that a session stands at a menu, and writes down when it began and ended.
 * Claude Code gets no key; Grok gets "this one time" (its menus: permission-prompt-grok-menu.test.ts).
 * The menus are the real rows of the programs. Spec: docs/specs/framework-permission-prompt-robustness.md
 */

import { describe, it, expect } from 'vitest';
import {
  APPROVAL_PROMPT_SIGNATURES,
  LAYER3_PERSIST_TICKS,
  MAX_ATTEMPTS,
  PermissionPromptAutoResolver,
  detectApprovalPrompt,
  detectPersistingMenu,
  toPaneTailLines,
  type PaneTailLine,
  type PermissionPromptResolverDeps,
  type ResolverAuditRow,
} from '../../src/monitoring/PermissionPromptAutoResolver.js';

// ─── Real render fixtures ────────────────────────────────────────────────────────

/** The exact Claude Code cd-redirection approval block, cursor on Yes. */
const CC_APPROVE_YES = [
  'Compound command contains cd with output redirection — manual approval required',
  'to prevent path resolution bypass.',
  'Do you want to proceed?',
  '❯ 1. Yes',
  '  2. No',
  '  Esc to cancel',
].join('\n');

/** Same block, but the ❯ selector cursor is on the NON-approve option (No). */
const CC_CURSOR_ON_NO = [
  'Compound command contains cd with output redirection — manual approval required',
  'to prevent path resolution bypass.',
  'Do you want to proceed?',
  '  1. Yes',
  '❯ 2. No',
  '  Esc to cancel',
].join('\n');

const CC_YES = toPaneTailLines(CC_APPROVE_YES);
const CC_NO = toPaneTailLines(CC_CURSOR_ON_NO);

const GROK = toPaneTailLines([
  '  ┃  Allow Edit to /private/tmp/hello.txt?',
  "  ┃  1 (●) Yes, and don't ask again for anything (always-approve mode)",
  '  ┃  2 (○) Yes, allow all edits during this session',
  '  ┃  3 (○) Yes',
  '  ┃  4 (○) No, reject (type to add feedback)',
  '  1/4:select  │  Tab:next option  │  Ctrl+o:always-approve  │  Ctrl+c:cancel  │  Esc:scrollback',
].join('\n'));

describe('toPaneTailLines', () => {
  it('drops empties, lead-strips text, and separates the leading glyph run', () => {
    const lines = toPaneTailLines('  ❯ 1. Yes\n\n   \n  2. No\n');
    expect(lines).toEqual<PaneTailLine[]>([
      { text: '1. Yes', leadGlyphs: '  ❯ ' },
      { text: '2. No', leadGlyphs: '  ' },
    ]);
  });

  it('the ❯ idle cursor line strips to empty text with the glyph in leadGlyphs', () => {
    const [line] = toPaneTailLines('❯ ');
    expect(line).toEqual({ text: '', leadGlyphs: '❯ ' });
  });
});

describe('detectPersistingMenu', () => {
  it('fires prose-AGNOSTICALLY on a glyph-led numbered menu + affordance with NO registry prose (drift)', () => {
    const drifted = toPaneTailLines(
      [
        'Some brand-new host wording we do not recognize at all',
        '❯ 1. Approve',
        '  2. Reject',
        '  Esc to cancel',
      ].join('\n'),
    );
    const m = detectPersistingMenu(drifted, false);
    expect(m).not.toBeNull();
    expect(m!.optionLabels).toEqual(['1. Approve', '2. Reject']);
  });

  it('fires on a menu whose cursor is on No', () => {
    const m = detectPersistingMenu(CC_NO, false);
    expect(m).not.toBeNull();
    expect(m!.optionLabels).toEqual(['1. Yes', '2. No']);
  });

  it('does NOT fire while generating', () => {
    expect(detectPersistingMenu(CC_NO, true)).toBeNull();
  });

  it('does NOT fire on a single glyph-led option with no affordance and <2 options', () => {
    const single = toPaneTailLines(['Some prompt', '❯ 1. Continue'].join('\n'));
    expect(detectPersistingMenu(single, false)).toBeNull();
  });

  it('does NOT fire when the only numbered lines are NOT glyph-led', () => {
    const noGlyph = toPaneTailLines(['Pick:', '  1. a', '  2. b', '  Esc to cancel'].join('\n'));
    expect(detectPersistingMenu(noGlyph, false)).toBeNull();
  });
});

function harness(earlier: unknown[] = []) {
  const ctrl = { now: 1_000_000, generating: false, off: false, again: null as PaneTailLine[] | null, sent: true };
  const rows: ResolverAuditRow[] = [];
  const keys: string[] = [];
  const ownerEntries: unknown[] = [];
  // The watcher once had a way into the owner's list. It is still handed in here, so that a case can say: never used.
  const deps: PermissionPromptResolverDeps & { raiseDefect: (entry: unknown) => void } = {
    raiseDefect: (entry) => { ownerEntries.push(entry); },
    sendKey: (_s, key) => { keys.push(key); return ctrl.sent; },
    reCaptureTail: async () => ctrl.again,
    isGenerating: () => ctrl.generating,
    appendAudit: (r) => { rows.push(r); },
    earlierRows: () => earlier,
    now: () => ctrl.now,
    emergencyDisabled: () => ctrl.off,
  };
  const resolver = new PermissionPromptAutoResolver(deps);
  /** n looks, five seconds apart; returns what the last one said. */
  const look = async (tail: PaneTailLine[] | null, n = 1, session = 'sess') => {
    let last;
    for (let i = 0; i < n; i++) {
      const said = resolver.evaluate(session, tail);
      await expect(said.then(() => 'looked'), 'a look at any screen, also one without a menu, comes to its end').resolves.toBe('looked');
      last = await said;
      ctrl.now += 5_000;
    }
    return last;
  };
  return { resolver, ctrl, rows, keys, ownerEntries, look, outcomes: () => rows.map((r) => r.outcome) };
}

describe('Claude Code: a menu is seen, and no key goes', () => {
  it.each([['on Yes', CC_YES], ['on No', CC_NO]])('cursor %s: no key, however long it stands', async (_n, tail) => {
    const h = harness();
    h.ctrl.again = tail;
    await h.look(tail, 40);
    expect(h.ownerEntries).toHaveLength(0);
    expect(h.keys).toEqual([]);
    expect(h.outcomes()).toEqual(['menu-observed', 'menu-unanswered-terminal']);
  });

  it('has no entry in the list of menus that get an answer', () => {
    expect(Object.keys(APPROVAL_PROMPT_SIGNATURES).sort()).toEqual(['antigravity-cli', 'grok-build']);
    expect(detectApprovalPrompt(CC_YES, 'claude-code', false)).toBeNull();
  });
});

describe('what the session record and the log say', () => {
  it('the record says since when, once, and is cleared when the menu is gone', async () => {
    const h = harness();
    expect(await h.look(CC_YES, LAYER3_PERSIST_TICKS)).toEqual({ since: new Date(1_000_000).toISOString(), kind: 'permission' });
    expect(await h.look(CC_YES)).toBeUndefined();
    expect(await h.look(null)).toBeUndefined(); // one look without the menu may be a redraw
    expect(await h.look(null)).toBeNull();
    expect(h.rows.at(-1)).toMatchObject({ outcome: 'menu-gone', stoodSeconds: (LAYER3_PERSIST_TICKS + 2) * 5 });
  });

  it('a menu that is gone after a moment leaves two lines and never reaches the record as open', async () => {
    const h = harness();
    await h.look(CC_YES);
    await h.look(null, 2);
    expect(h.outcomes()).toEqual(['menu-observed', 'menu-gone']);
  });

  it('a session that ended has no open menu any more; another session is not touched', async () => {
    const h = harness();
    await h.look(CC_YES, LAYER3_PERSIST_TICKS);
    expect(await h.look(null, 3, 'other')).toBeNull();
    h.resolver.sweep(new Set(['other']));
    expect(h.rows.at(-1)).toMatchObject({ sessionName: 'sess', outcome: 'session-ended' });
    expect(h.rows.every((r) => r.sessionName === 'sess')).toBe(true);
    const n = h.rows.length;
    h.resolver.sweep(new Set(['other']));
    expect(h.rows).toHaveLength(n);
  });

  it('a server restart keeps the first time, and writes no second first line', async () => {
    const before = harness();
    await before.look(CC_YES, LAYER3_PERSIST_TICKS);
    const after = harness(JSON.parse(JSON.stringify(before.rows)));
    after.ctrl.now = 1_600_000;
    await after.look(CC_YES);
    await after.look(null, 2);
    expect(after.outcomes()).toEqual(['menu-gone']);
    expect(after.rows[0].stoodSeconds).toBeGreaterThanOrEqual(600);
  });

  it('a menu answered while the server was down is closed, and no question stays open', async () => {
    const before = harness();
    await before.look(CC_YES, LAYER3_PERSIST_TICKS);
    const after = harness(before.rows);
    expect(await after.look(null, 2)).toBeNull();
    expect(after.outcomes()).toEqual(['menu-gone']);
  });

  it('old and broken lines of the log open nothing', async () => {
    const h = harness([
      { ts: 1, sessionName: 'sess', fingerprint: 'x', outcome: 'menu-observed' }, // before 2027: no kind
      null, 'text', { kind: 'menu' },
    ]);
    await h.look(null, 3);
    h.resolver.sweep(new Set());
    expect(h.rows).toEqual([]);
  });

  it('nothing of the screen reaches the log', async () => {
    const h = harness();
    const secret = toPaneTailLines(['Do you want to proceed?', '❯ 1. Yes sk-invented-123', '  2. No', '  Esc to cancel'].join('\n'));
    await h.look(secret, LAYER3_PERSIST_TICKS);
    h.ctrl.again = GROK;
    await h.look(GROK);
    expect(h.ownerEntries).toHaveLength(0);
    expect(JSON.stringify(h.rows)).not.toMatch(/sk-invented|proceed\?|hello\.txt/);
  });

  it('working, or switched off: nothing is seen', async () => {
    const h = harness();
    h.ctrl.generating = true;
    await h.look(CC_YES, 5);
    h.ctrl.generating = false;
    h.ctrl.off = true;
    expect(await h.look(CC_YES, 5)).toBeNull(); // nobody looks: the record claims no question
    expect(h.rows).toEqual([]);
    expect(h.resolver.guardStatus().enabled).toBe(false);
  });
});

describe('Grok: the answer "this one time"', () => {
  it('presses the digit of that row and writes the choices, the answer and why', async () => {
    const h = harness();
    h.ctrl.again = GROK;
    await h.look(GROK);
    expect(h.keys).toEqual(['3']);
    expect(h.rows.at(-1)).toMatchObject({ sessionName: 'sess', ts: 1_000_000, outcome: 'answered', keySent: '3', choices: '1:always 2:always 3:once 4:no' });
    expect(h.rows.at(-1)!.reason).toMatch(/this one time/);
  });

  it.each([['gone', null], ['another menu', CC_YES]])('no key when a second look right before it finds it %s', async (_n, again) => {
    const h = harness();
    h.ctrl.again = again;
    await h.look(GROK, 3);
    expect(h.keys).toEqual([]);
    expect(h.outcomes().filter((o) => o === 'race-aborted')).toHaveLength(1);
  });

  it('stops after a few keys that did not help, and the menu then counts as standing', async () => {
    const h = harness();
    h.ctrl.again = GROK;
    await h.look(GROK, MAX_ATTEMPTS + 5);
    expect(h.ownerEntries).toHaveLength(0);
    expect(h.keys).toHaveLength(MAX_ATTEMPTS);
    expect(h.outcomes().filter((o) => o === 'keys-given-up')).toHaveLength(1);
    expect(h.outcomes()).toContain('menu-unanswered-terminal');
  });

  it('a key that did not go is no attempt; a menu that was gone starts anew', async () => {
    const h = harness();
    h.ctrl.again = GROK;
    h.ctrl.sent = false;
    await h.look(GROK, MAX_ATTEMPTS + 1);
    h.ctrl.sent = true;
    await h.look(GROK, MAX_ATTEMPTS);
    await h.look(null, 2);
    await h.look(GROK);
    expect(h.rows.filter((r) => r.outcome === 'send-failed')).toHaveLength(1);
    expect(h.keys).toHaveLength(2 * MAX_ATTEMPTS + 2);
    expect(h.rows.filter((r) => r.outcome === 'answered')).toHaveLength(2);
  });
});

describe("detectPersistingMenu — codex's `Press enter to continue` footer", () => {
  /**
   * Verbatim from the codex 0.147.0 pane behind the 2026-08-22 session-death
   * incident. Without the footer taught here this menu was not seen: its
   * last line is `Press enter to continue`, which the "genuine bottom" predicate did
   * not recognise as menu structure — the same way grok's `1/3:select` footer was
   * missed before it was added.
   */
  const CODEX_UPDATE_MENU = toPaneTailLines(
    [
      '  ✨ Update available! 0.147.0 -> 0.149.0',
      '',
      '  Release notes: https://github.com/openai/codex/releases/latest',
      '',
      '› 1. Update now (runs `npm install -g @openai/codex`)',
      '  2. Skip',
      '  3. Skip until next version',
      '',
      '  Press enter to continue',
    ].join('\n'),
  );

  it('is DETECTED, so a stuck codex session is reported rather than silent', () => {
    const m = detectPersistingMenu(CODEX_UPDATE_MENU, false);
    expect(m).not.toBeNull();
    expect(m!.optionLabels.length).toBe(3);
  });

  it('is still declined while the pane is generating', () => {
    expect(detectPersistingMenu(CODEX_UPDATE_MENU, true)).toBeNull();
  });

  it('the footer alone is not a menu — it still needs glyph-led numbered options', () => {
    const footerOnly = toPaneTailLines('  Some prose output\n  Press enter to continue');
    expect(detectPersistingMenu(footerOnly, false)).toBeNull();
  });
});
