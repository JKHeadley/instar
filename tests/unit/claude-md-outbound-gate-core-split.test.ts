/**
 * The Outbound Message Gate section is split between the always-loaded core and the
 * generated messaging reference file (.instar/reference/messaging.md, or one of its parts).
 * Supporting documents: docs/specs/claude-md-core-headroom-gate-trim.eli16.md and
 * upgrades/side-effects/claude-md-core-headroom-gate-trim.md.
 *
 * On 2026-12-08 the core had 2,005 characters free against the 2,000 floor in
 * tests/unit/claude-md-core-headroom.test.ts, so any change adding one core row failed
 * after its test run. The gate's override mechanics (metadata fields, the relay-script
 * flags, how to tell whether nudges are live) moved to the reference section
 * "Answering an outbound-gate nudge". The rules an agent needs at send time stay in the
 * core: nudges are revised or overridden with a reason, never dropped or looped, and the
 * two walls (a live credential, the self-stop family) take no override.
 *
 * Both sides are checked: what must stay in the core, and that the moved text is
 * present exactly once in the full document and lands in a reference file, so no
 * migrator content-sniff appends a second copy.
 */

import { describe, it, expect } from 'vitest';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { renderLayoutClaudeMd, renderReferenceFiles } from '../../src/scaffold/claudeMdLayout.js';

function build(hasTelegram: boolean) {
  const migrator = new PostUpdateMigrator({
    projectDir: '/nonexistent-gate-split',
    stateDir: '/nonexistent-gate-split/.instar',
    port: 4098,
    hasTelegram,
    projectName: 'cml-abcdef',
  });
  const full = migrator.buildCanonicalClaudeMd();
  return { full, core: renderLayoutClaudeMd(full, ''), refs: renderReferenceFiles(full) };
}

/** The core's "### Outbound Message Gate" section, up to the next heading. */
function gateSection(core: string): string {
  const start = core.indexOf('### Outbound Message Gate');
  expect(start, 'the gate section is in the core').toBeGreaterThanOrEqual(0);
  const rest = core.slice(start + 1);
  const next = rest.search(/\n#{2,3} /);
  return next < 0 ? rest : rest.slice(0, next);
}

const MOVED_MARKERS = [
  'File-path feedback is always a NUDGE',
  'EVERY FLAG GOES BEFORE THE TOPIC ID',
  '**Wall 1 — a LIVE credential**',
  '**Wall 2 — the self-stop family**',
  '**How to tell whether this is live here**',
];

describe.each([true, false])('Outbound Message Gate core/reference split (Telegram %s)', (hasTelegram) => {
  const { full, core, refs } = build(hasTelegram);

  it('the core keeps the send-time rules: revise or override with a reason, never drop or loop, two walls', () => {
    const gate = gateSection(core);
    expect(gate).toContain('File-path feedback is always a nudge');
    expect(gate).toContain('tone-gate-blocked');
    expect(gate).toContain('**Nudges and walls.**');
    expect(gate).toContain('tone-gate-advisory');
    expect(gate).toContain('an override without a reason is refused');
    expect(gate).toContain('never drop it silently and never re-send in a loop');
    expect(gate).toContain('a live credential in the text');
    expect(gate).toContain('the self-stop family B15–B19');
    expect(gate).toContain('"Answering an outbound-gate nudge"');
    // The pointer also names the moved text's opening words, which the Codex/Gemini copies carry without the heading.
    expect(gate).toContain('open with a bold line on file-path feedback');
    expect(gate).toContain('**Every ask carries its links.**');
    expect(gate).toContain('**Sending the operator to a page: link, words, and look first.**');
  });

  it('the mechanics are not in the core', () => {
    for (const marker of MOVED_MARKERS) expect(core, marker).not.toContain(marker);
  });

  it('each moved rule is in the full document exactly once (no migrator re-append)', () => {
    for (const marker of MOVED_MARKERS) expect(full.split(marker).length - 1, marker).toBe(1);
  });

  it('the moved rules land in a messaging reference file under their own heading', () => {
    const holders = [...refs].filter(([, body]) => body.includes('### Answering an outbound-gate nudge'));
    expect(holders.map(([file]) => file)).toHaveLength(1);
    const [file, body] = holders[0];
    expect(file).toMatch(/^messaging(-\d+)?\.md$/);
    for (const marker of MOVED_MARKERS) expect(body, marker).toContain(marker);
  });

  it('the core names the new reference section, so the agent sees it exists', () => {
    expect(core).toContain('Answering an outbound-gate nudge');
  });
});
