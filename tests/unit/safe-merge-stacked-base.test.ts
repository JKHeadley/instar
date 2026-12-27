import { describe, expect, it } from 'vitest';
import { capabilities, parseArgs, runStackedMergeWithGuard, stackedBaseRefusal, stackedBranchProtection, stackedMainHealthRefusal, UsageError } from '../../scripts/safe-merge.mjs';

describe('stacked-tree merge base guard', () => {
  const base = 'a'.repeat(40);
  const head = 'b'.repeat(40);
  const current = { state: 'OPEN', baseRefName: 'main', baseRefOid: '9'.repeat(40), headRefOid: head, isDraft: false, title: 'safe change', labels: [] };

  it('accepts only the exact open, unheld main base and pinned head', () => {
    expect(stackedBaseRefusal(current, base, head, base)).toBeNull();
    expect(stackedBaseRefusal({ ...current, baseRefOid: 'c'.repeat(40) }, base, head, base)).toBeNull();
    expect(stackedBaseRefusal(current, base, head, 'c'.repeat(40))).toBe('stacked-base-moved');
    expect(stackedBaseRefusal(current, base, head, null)).toBe('stacked-base-unreadable');
    expect(stackedBaseRefusal({ ...current, headRefOid: 'c'.repeat(40) }, base, head, base)).toBe('stacked-base-moved');
    expect(stackedBaseRefusal({ ...current, state: 'CLOSED' }, base, head, base)).toBe('stacked-base-moved');
    expect(stackedBaseRefusal({ ...current, isDraft: true }, base, head, base)).toBe('stacked-base-moved');
    expect(stackedBaseRefusal({ ...current, title: '[HOLD] safe change' }, base, head, base)).toBe('stacked-base-moved');
    expect(stackedBaseRefusal({ ...current, labels: [{ name: 'hold' }] }, base, head, base)).toBe('stacked-base-moved');
  });

  it('refuses an unreadable base and validates the CLI pin as a full SHA', () => {
    expect(stackedBaseRefusal(null, base, head, base)).toBe('stacked-base-unreadable');
    expect(parseArgs(['12', '--expected-base-sha', base]).expectedBaseSha).toBe(base);
    expect(() => parseArgs(['12', '--expected-base-sha', 'abc1234'])).toThrow(UsageError);
  });

  it('requires a fresh healthy main read and fails closed for red or unreadable health', () => {
    expect(stackedMainHealthRefusal({ state: 'healthy' })).toBeNull();
    expect(stackedMainHealthRefusal({ state: 'main-red' })).toBe('refused:main-red');
    expect(stackedMainHealthRefusal(null)).toBe('refused:main-red');
    // A record tested on exactly the live main, or with only certified releases since, passes on the pinned base.
    const main = 'b'.repeat(40), old = 'c'.repeat(40);
    const rec = (baseSha: string) => ({ pr: 7, headSha: 'a'.repeat(40), baseSha });
    const red = { state: 'main-red', mainHead: main };
    expect(stackedMainHealthRefusal(red, rec(main), main)).toBeNull();
    expect(stackedMainHealthRefusal(red, rec(old), main)).toBe('refused:main-red');
    expect(stackedMainHealthRefusal({ ...red, releaseAdmitted: [rec(old)] }, rec(old), main)).toBeNull();
    expect(stackedMainHealthRefusal(red, rec(main), old)).toBe('refused:main-red');
    expect(stackedMainHealthRefusal({ ...red, state: 'unknown' }, rec(main), main)).toBe('refused:main-red');
  });

  it('does not merge when main turns red while the final PR and live-main reads are in flight', async () => {
    const events: string[] = [];
    let health: { state: string } = { state: 'healthy' };
    const guarded = await runStackedMergeWithGuard({
      expectedBaseSha: base,
      pinnedHead: head,
      readCurrentPr: async () => { events.push('pr'); health = { state: 'main-red' }; return current; },
      readLiveMain: async () => { events.push('main'); return base; },
      readMainHealth: async () => { events.push('health'); return health; },
      merge: async () => { events.push('merge'); return 'merged'; },
    });
    expect(guarded.reason).toBe('main-red');
    expect(events).toEqual(['pr', 'main', 'health']);
    expect(events).not.toContain('merge');
  });

  it('advertises support so an older safe-merge refuses the stacked attempt', () => {
    expect(capabilities().features).toContain('expected-base-sha');
  });
});

describe('stacked guard composed with dependent retargeting (fakes only)', () => {
  const repo = 'JKHeadley/instar';
  const base = 'a'.repeat(40);
  const head = 'b'.repeat(40);
  const readyPr = { state: 'OPEN', baseRefName: 'main', baseRefOid: base, headRefOid: head, isDraft: false, title: 'parent', labels: [] };
  const restParent = (draft = false) => ({
    state: 'open', draft, head: { ref: 'feature/parent', sha: head, repo: { full_name: repo } },
    base: { ref: 'main', repo: { full_name: repo } },
  });

  /** A fake GitHub: records every call in order; one open dependent on the parent branch. */
  function fakeGitHub(opts: { mainShas?: (string | Error)[]; health?: { state: string } | Error; pr?: object; restDraft?: boolean } = {}) {
    const events: string[] = [];
    const mainShas = [...(opts.mainShas ?? [base, base])];
    let child = { number: 7, state: 'open', draft: false, base: { ref: 'feature/parent' }, head: { sha: 'c'.repeat(40) } };
    const api = (argv: string[]) => {
      if (argv.includes('PATCH')) { events.push('PATCH'); child = { ...child, base: { ref: 'main' } }; return child; }
      if (argv.includes('POST')) { events.push('POST'); return { id: 1 }; }
      if (argv[1].includes('?state=open&base=')) { events.push('list'); return child.base.ref === 'feature/parent' ? [[child]] : [[]]; }
      if (argv[1] === `repos/${repo}/pulls/1`) { events.push('parent'); return restParent(opts.restDraft); }
      events.push('child'); return child;
    };
    const writes = () => events.filter(e => e === 'PATCH' || e === 'POST' || e === 'merge');
    const run = (hasDependents?: () => boolean) => runStackedMergeWithGuard({
      expectedBaseSha: base,
      pinnedHead: head,
      hasDependents,
      readCurrentPr: async () => { events.push('pr'); return opts.pr ?? readyPr; },
      readLiveMain: async () => {
        events.push('main');
        const next = mainShas.length > 1 ? mainShas.shift()! : mainShas[0];
        if (next instanceof Error) throw next;
        return next;
      },
      readMainHealth: async () => {
        events.push('health');
        if (opts.health instanceof Error) throw opts.health;
        return opts.health ?? { state: 'healthy' };
      },
      prepare: () => stackedBranchProtection({ repo, pr: 1, pinnedHead: head, api }),
      merge: async (moved: number[]) => { events.push('merge'); return { status: 0, moved }; },
    });
    const counted = () => stackedBranchProtection({ repo, pr: 1, pinnedHead: head, api, listOnly: true }).length > 0;
    return { events, writes, run, counted };
  }

  it('counting dependents writes nothing; with one, or with an unread count, the check still precedes the first write', async () => {
    for (const unread of [false, true]) {
      const gh = fakeGitHub();
      const guarded = await gh.run(unread ? () => { throw new Error('502'); } : gh.counted);
      expect(guarded.prepared).toEqual([7]);
      const beforeWrite = gh.events.slice(0, gh.events.indexOf('PATCH'));
      expect(beforeWrite).toEqual(expect.arrayContaining(['pr', 'main', 'health']));
      expect(gh.events.slice(-4)).toEqual(['pr', 'main', 'health', 'merge']);
    }
  });

  it('checks eligibility before any dependent write, then re-guards fresh before the merge', async () => {
    const gh = fakeGitHub();
    const guarded = await gh.run();
    expect(guarded.reason).toBeNull();
    expect(guarded.prepared).toEqual([7]);
    expect(guarded.mergeResult).toEqual({ status: 0, moved: [7] });
    const firstWrite = gh.events.indexOf('PATCH');
    expect(gh.events.slice(0, 3)).toEqual(['pr', 'main', 'health']);
    expect(firstWrite).toBeGreaterThan(2);
    expect(gh.events.slice(-4)).toEqual(['pr', 'main', 'health', 'merge']);
  });

  it('a stale expected base at entry makes zero PATCH, POST and merge calls', async () => {
    const gh = fakeGitHub({ mainShas: ['d'.repeat(40)] });
    expect((await gh.run()).reason).toBe('stacked-base-moved');
    expect(gh.writes()).toEqual([]);
    expect(gh.events).not.toContain('list');
  });

  it('an unreadable live main makes zero writes', async () => {
    const gh = fakeGitHub({ mainShas: [new Error('502')] });
    expect((await gh.run()).reason).toBe('stacked-base-unreadable');
    expect(gh.writes()).toEqual([]);
  });

  it('a red or unreadable main health makes zero writes', async () => {
    for (const health of [{ state: 'main-red' }, new Error('down')]) {
      const gh = fakeGitHub({ health });
      expect((await gh.run()).reason).toBe('main-red');
      expect(gh.writes()).toEqual([]);
    }
  });

  it('a draft parent makes zero writes, whether seen by the guard or by the REST read', async () => {
    const viaGuard = fakeGitHub({ pr: { ...readyPr, isDraft: true } });
    expect((await viaGuard.run()).reason).toBe('stacked-base-moved');
    expect(viaGuard.writes()).toEqual([]);
    const viaRest = fakeGitHub({ restDraft: true });
    const guarded = await viaRest.run();
    expect(guarded.reason).toBe('stack-protection');
    expect(guarded.detail).toContain('draft');
    expect(viaRest.writes()).toEqual([]);
  });

  it('main moving during retargeting still prevents the merge', async () => {
    const gh = fakeGitHub({ mainShas: [base, 'e'.repeat(40)] });
    const guarded = await gh.run();
    expect(guarded.reason).toBe('stacked-base-moved');
    expect(guarded.prepared).toEqual([7]);
    expect(gh.events).toContain('PATCH');
    expect(gh.events).not.toContain('merge');
  });

  it('without a prepare step keeps the single fresh guard before merge', async () => {
    const events: string[] = [];
    const guarded = await runStackedMergeWithGuard({
      expectedBaseSha: base, pinnedHead: head,
      readCurrentPr: async () => { events.push('pr'); return readyPr; },
      readLiveMain: async () => { events.push('main'); return base; },
      readMainHealth: async () => { events.push('health'); return { state: 'healthy' }; },
      merge: async () => { events.push('merge'); return 'merged'; },
    });
    expect(guarded.reason).toBeNull();
    expect(events).toEqual(['pr', 'main', 'health', 'merge']);
  });
});
