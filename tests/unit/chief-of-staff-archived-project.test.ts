/**
 * Two projects in one conversation are a real question for the overview. An archived one is not: it is history,
 * and there is no way to take the conversation off its record.
 */
import { describe, expect, it } from 'vitest';
import { buildProjectCoverage } from '../../src/core/ChiefOfStaffProjectProgress.js';
import type { Initiative, InitiativeStatus } from '../../src/core/InitiativeTracker.js';

const project = (id: string, status: InitiativeStatus) => ({ id, title: `Project ${id}`, kind: 'project', status, telegramTopicId: '123' }) as unknown as Initiative;
const bound = [{ conversationKey: 'telegram:123', title: 'Garden' }] as unknown as Parameters<typeof buildProjectCoverage>[0];
const row = (tracked: typeof bound, root: string | null, ...projects: Initiative[]) =>
  buildProjectCoverage(tracked, projects, root).map((r) => [r.title, r.disposition, r.projectIds]);

describe('an archived project no longer competes', () => {
  it('two archived and one new project: the new one, with its own title', () => {
    expect(row([], null, project('old', 'archived'), project('older', 'archived'), project('new', 'active')))
      .toEqual([['Project new', 'awaiting-binding', ['new']]]);
  });

  it('a followed conversation is followed again, and the root conversation is the root again', () => {
    const both = [project('old', 'archived'), project('new', 'active')];
    expect(row(bound, null, ...both)).toEqual([['Garden', 'tracked', ['new']]]);
    expect(row(bound, 'telegram:123', ...both)).toEqual([['Garden', 'chief-of-staff-root', ['new']]]);
  });

  it('a followed conversation whose projects are all archived still lists them', () => {
    expect(row(bound, null, project('b', 'archived'), project('a', 'archived'))).toEqual([['Garden', 'tracked', ['a', 'b']]]);
  });
});

describe('what stays', () => {
  it('two projects that are not archived are still a question, whatever their state', () => {
    for (const other of ['active', 'paused', 'halted', 'awaiting-user', 'completed', 'abandoned'] as const) {
      expect(row([], null, project('a', 'active'), project('b', other)), other).toEqual([['Project a', 'ambiguous-membership', ['a', 'b']]]);
    }
  });

  it('one archived project: listed where the conversation is followed, no row where it is not', () => {
    expect(row(bound, null, project('old', 'archived'))).toEqual([['Garden', 'tracked', ['old']]]);
    expect(row([], null, project('old', 'archived'))).toEqual([]);
  });
});
