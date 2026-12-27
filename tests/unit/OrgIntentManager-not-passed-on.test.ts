/** What stands in ORG-INTENT.md and reaches no session is named by its place, and nothing else changes. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OrgIntentManager, formatNotPassedOn } from '../../src/core/OrgIntentManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'org-left-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/OrgIntentManager-not-passed-on.test.ts' }); });

const NONE = { lines: [], identityLines: [] };
function file(...lines: string[]): OrgIntentManager {
  fs.writeFileSync(path.join(dir, 'ORG-INTENT.md'), lines.join('\n'));
  return new OrgIntentManager(dir);
}

describe('lines of the shared intent file that reach no session', () => {
  it('names a sentence, a numbered line and a second section of the same name, with section and line', () => {
    const m = file('# Organizational Intent: Corner Bakery', '', '## Constraints', 'Ovens are checked twice.', '- Never sell old bread', '', '1. Never skip the till', '', '## Values', '- Warmth', '', '## Goals', '- Bake early', '## Values', '- Patience');
    expect(m.notPassedOn()).toEqual({ lines: [{ section: 'Constraints', line: 4 }, { section: 'Constraints', line: 7 }, { section: 'Values', line: 15 }], identityLines: [] });
    // The second section of a name is not read behind another section, as before.
    expect(m.parse()!.values).toEqual(['Warmth']);
    expect(m.parse()!.constraints.map((c) => c.text)).toEqual(['Never sell old bread']);
    // Right behind the first one it is read along, as before, so nothing is named.
    const next = file('# Organizational Intent: Corner Bakery', '## Values', '- Warmth', '## Values', '- Patience');
    expect(next.parse()!.values).toEqual(['Warmth', 'Patience']);
    expect(next.notPassedOn()).toEqual(NONE);
  });

  it('names the lines of a file in which no section is known', () => {
    const m = file('# Organizational Intent: Corner Bakery', '## House Rules', '- Never sell old bread', '- Greet everybody');
    expect(m.parse()).toBeNull();
    expect(m.notPassedOn().lines).toEqual([{ section: 'House Rules', line: 3 }, { section: 'House Rules', line: 4 }]);
  });

  it('keeps an item whole when it goes on in the next line', () => {
    const m = file('# Organizational Intent: Corner Bakery', '## Constraints', '- Never sell bread', '  that is older than a day', '- Never leave the oven', 'without a second person', '', 'A sentence of its own.', '## Identity', '### Why People Stay', '- The smell', '  in the morning');
    expect(m.parse()!.constraints.map((c) => c.text)).toEqual(['Never sell bread that is older than a day', 'Never leave the oven without a second person']);
    expect(m.parse()!.identity!.bindingStatements).toEqual(['The smell in the morning']);
    expect(m.notPassedOn().lines).toEqual([{ section: 'Constraints', line: 8 }]);
  });

  it('says of the section Identity that it is checked and not shown', () => {
    const m = file('# Organizational Intent: Corner Bakery', '## Constraints', '- Never sell old bread', '## Identity', '### Not For', '- Large orders');
    expect(m.notPassedOn()).toEqual({ lines: [], identityLines: [6] });
    expect(formatNotPassedOn(m.notPassedOn())).toBe('Section Identity of ORG-INTENT.md is checked, but not shown at a session start: line 6.');
  });

  it('reports nothing for a clean file, for comments, for an unfilled template and for no file', () => {
    expect(new OrgIntentManager(dir).notPassedOn()).toEqual(NONE);
    const template = ['# Organizational Intent: Corner Bakery', '', '> Shared purpose that all agents in this organization inherit.', '', '## Constraints (Mandatory — agents cannot override)', '', '<!-- Hard boundaries. -->', '', '## Values', '', '<!-- one', 'two', 'three -->'];
    expect(file(...template).notPassedOn()).toEqual(NONE);
    const clean = file(...template, '- Warmth', '## Purpose', 'We bake for the street.', '', 'Every day.', '## Ask First', '- Before a new recipe', '## Tradeoff Hierarchy', 'Safety > Taste > Speed', '## Also In This Policy', '**Holidays**', 'Closed in August.');
    expect(clean.notPassedOn()).toEqual(NONE);
    expect(formatNotPassedOn(clean.notPassedOn())).toBeNull();
    expect(clean.parse()).toMatchObject({ purpose: 'We bake for the street.\n\nEvery day.', askFirst: ['Before a new recipe'], tradeoffHierarchy: ['Safety', 'Taste', 'Speed'], otherText: '**Holidays**\nClosed in August.' });
  });

  it('is one line at most, also when much is left out', () => {
    const left = { lines: Array.from({ length: 13 }, (_, i) => ({ section: 'x', line: i + 1 })), identityLines: [] };
    expect(formatNotPassedOn(left)).toBe('13 lines of ORG-INTENT.md are not passed on: lines 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 and 3 more.');
    expect(formatNotPassedOn({ lines: [{ section: 'x', line: 4 }], identityLines: [] })).toBe('1 line of ORG-INTENT.md is not passed on: line 4.');
  });
});
