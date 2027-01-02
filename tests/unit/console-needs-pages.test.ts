import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { reminderTimes, chatRequestLinks, setInboxMode, homeNeedsModel, mountNeedsStrip, needGroups, stripModel, STRIP_REFRESH_MS } from '../../dashboard/console/needs-strip.js';
import { readHeaders } from '../../dashboard/console/needs-actions.js';

const next = 'next+?=/';
const first = 'first/';
const cardHref = (number: number) => `#/work/board?card=wc_${number.toString(16).padStart(16, '0')}`;
function page(start = 0) {
  const count = 105;
  return { ok: true, data: { count, complete: true, couldNotCheck: [], truncated: true,
    items: Array.from({ length: Math.min(100, count - start) }, (_, i) => {
      const number = start + i + 1;
      return { title: `Need ${number}`, why: 'Review this card', tone: 'attn', action: { kind: 'href', href: cardHref(number) } };
    }),
    continuation: { start, nextCursor: start === 0 ? next : null, previousCursor: start === 0 ? null : first },
  } };
}

describe('grouping Needs-you requests', () => {
  it('keeps every action, including identical titles, and uses source fields rather than title guesses', () => {
    const rows = [
      { title: 'Approve this', source: 'health', tone: 'bad', action: { kind: 'attention' } },
      { title: 'Same title', source: 'workBoard', tone: 'attn', action: { kind: 'href', href: '#/one' } },
      { title: 'Same title', source: 'plans', tone: 'attn', action: { kind: 'href', href: '#/two' } },
      { title: 'An unfamiliar request', source: 'future-source', action: { kind: 'href', href: '#/three' } },
    ];
    const groups = needGroups(rows);
    expect(groups.map(g => g.label)).toEqual(['Problems to check', 'Work that needs you', 'Plans to review', 'Other requests']);
    expect(groups.flatMap(g => g.rows)).toEqual(rows);
  });
});

describe('Needs-you transport contract', () => {
  it('sends the in-place contract on every Needs page without changing other reads', () => {
    expect(readHeaders('/needs', 'owner-token')).toEqual({
      Authorization: 'Bearer owner-token',
      'X-Instar-Needs-Contract': 'in-place-v2',
    });
    expect(readHeaders('/needs?cursor=next', 'owner-token')).toEqual({
      Authorization: 'Bearer owner-token',
      'X-Instar-Needs-Contract': 'in-place-v2',
    });
    expect(readHeaders('/health', 'owner-token')).toEqual({ Authorization: 'Bearer owner-token' });
  });
});

describe('paging the Needs-you strip', () => {
  let dom: JSDOM, host: HTMLElement, stop: () => void;
  beforeEach(() => {
    vi.useFakeTimers();
    dom = new JSDOM('<section></section>', { pretendToBeVisual: true, url: 'https://example.test/' });
    vi.stubGlobal('document', dom.window.document);
    host = document.querySelector('section')!;
  });
  afterEach(() => { stop?.(); dom.window.close(); vi.unstubAllGlobals(); vi.useRealTimers(); });
  async function mount(get: (path: string) => Promise<unknown>) {
    stop = mountNeedsStrip(host, { get, hrefFor: (a: { href: string }) => a.href, open: true });
    await Promise.resolve();
  }
  async function press(label: string) {
    const control = Array.from(host.querySelectorAll('button')).find(b => b.textContent === label);
    expect(control, label).toBeTruthy();
    control!.click();
    await Promise.resolve();
  }
  it.each([true, false])('opens a single referenced request and retains the fallback, Home = %s', async home => {
    const linkRef = 'a'.repeat(32);
    const row = { legacy: true, parser: 'legacy-v1', title: 'Cedar', action: { kind: 'href', href: '#/people/secrets?s=waiting' } };
    const data = { schemaVersion: 2, count: 2, complete: true, items: [{ ...row, linkRef, action: { kind: 'href', href: '#/capacity/accounts?s=needs' } }, row] };
    stop = mountNeedsStrip(host, { get: async () => ({ ok: true, data }), hrefFor: (a: {href: string}) => a.href, home, open: true });
    await Promise.resolve();
    expect(host.querySelector('a')?.getAttribute('href')).toBe('#/needs?ref=' + linkRef);
    if (!home) expect(host.querySelectorAll('a')[1]?.getAttribute('href')).toBe(row.action.href);
  });
  it('offers only future distinct local times on Sunday and Monday', () => {
    const sunday = new Date(2026, 11, 27, 14);
    expect(reminderTimes(sunday).map(([, t]) => t)).toEqual([new Date(2026, 11, 27, 17).getTime(), new Date(2026, 11, 28, 9).getTime()]);
    expect(reminderTimes(new Date(2026, 11, 28, 9)).at(-1)[1]).toBe(new Date(2027, 0, 4, 9).getTime());
  });
  it('counts Later apart, keeps its question reachable, and shows the original row on a rejected change', async () => {
    vi.stubGlobal('localStorage', dom.window.localStorage);
    dom.window.localStorage.setItem('instar_token', 'synthetic');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({}) }));
    await mount(async path => {
      const later = path.includes('inbox=later');
      const item = { title: later ? 'Which pot?' : 'Which plant?', action: { kind: 'href', href: '#/garden' },
        reminder: { ref: 'later:' + '1'.repeat(64), until: later ? Date.now() + 60000 : null, changedMs: 0 } };
      return { ok: true, data: { complete: true, count: 1, items: [item], inbox: { active: 1, later: 1, available: true, showingLater: later } } };
    });
    setInboxMode(host, true);
    await vi.advanceTimersByTimeAsync(0);
    expect(chatRequestLinks(host)).toHaveLength(1);
    await press('Remind me');
    await vi.advanceTimersByTimeAsync(0);
    expect(host.textContent).toContain('Couldn’t save');
    expect(host.textContent).toContain('Which plant?');
    await press('Later · 1');
    await vi.advanceTimersByTimeAsync(0);
    expect(host.textContent).toContain('Which pot?');
    expect(host.textContent).toContain('Undo');
    expect(host.textContent).toContain('Change');
    expect(chatRequestLinks(host)).toHaveLength(0);
    const picker = host.querySelector('details')!;
    picker.open = true;
    const date = picker.querySelector('input')!;
    date.value = '2031-03-03T16:00';
    await vi.advanceTimersByTimeAsync(STRIP_REFRESH_MS);
    expect(host.querySelector('details[open] input')).toBe(date);
    expect(date.value).toBe('2031-03-03T16:00');
  });
  it('keeps Undo beside its own sentence, never beside the result of another request', async () => {
    vi.stubGlobal('localStorage', dom.window.localStorage);
    dom.window.localStorage.setItem('instar_token', 'synthetic');
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { body: string }) => {
      const { ref, until } = JSON.parse(init.body);
      return { ok: true, status: 200, json: async () => ({ reminder: { ref, until, changedMs: 1 } }) };
    }));
    let off = false;
    const row = (n: string) => ({ title: 'Which pot ' + n + '?', action: { kind: 'approval', requestId: 'request-' + n },
      reminder: { ref: 'later:' + n.repeat(64), until: null, changedMs: 0 } });
    stop = mountNeedsStrip(host, { open: true, signedAdapters: { approval: vi.fn().mockResolvedValue('completed') },
      get: async () => ({ ok: true, data: { schemaVersion: 2, complete: true, count: off ? 1 : 2, items: off ? [row('2')] : [row('1'), row('2')],
        inbox: { active: off ? 1 : 2, later: off ? 1 : 0, available: true, showingLater: false } } }) });
    setInboxMode(host, true);
    await vi.advanceTimersByTimeAsync(0);
    off = true;
    await press('Remind me');
    await vi.advanceTimersByTimeAsync(0);
    const undo = () => [...host.querySelectorAll('button')].filter(b => b.textContent === 'Undo').length;
    expect(host.textContent).toContain('Which pot 1? will return on');
    expect(undo()).toBe(1);
    await press('Review approval');
    await vi.advanceTimersByTimeAsync(0);
    expect(host.textContent).toContain('The request was completed.');
    expect(undo()).toBe(0);
  });
  it('shows an explicit link from each legacy row to its own request', async () => {
    const href = cardHref(1);
    await mount(async () => ({ ok: true, data: { schemaVersion: 1, count: 2, complete: true, items: [
      { title: 'Project decision', why: 'Choose which workspace to keep.', action: { kind: 'href', href }, card: { href } },
      { title: 'Sign-in request', why: 'Complete the sign-in on Studio.', action: { kind: 'href', href: '#/capacity/accounts?s=needs' } },
    ] } }));
    const links = [...host.querySelectorAll('a.needs-row')];
    expect(links.map(link => [link.getAttribute('href'), link.querySelector('.needs-row-action')?.textContent])).toEqual([
      [href, 'Open card'], ['#/capacity/accounts?s=needs', 'Open details'],
    ]);
    expect(links[0].querySelector('.needs-why')?.textContent).toBe('Choose which workspace to keep.');
    expect(links[0].querySelector('a')).toBeNull();
  });

  it('uses the server count while showing only supported strict actions', async () => {
    const response = { ok: true, data: { schemaVersion: 2, count: 4, complete: false, divertedCount: 2,
      couldNotCheck: ['one source'], items: [
        { title: 'Physical step', action: { kind: 'instructions', steps: ['First', 'Second'] } },
        { title: 'Nonlocal step', localAction: false, action: { kind: 'instructions', steps: ['Do not display'] } },
        { title: 'Unavailable credential', localAction: true, action: { kind: 'credential', requestId: 'opaque' } },
        { title: 'Old referral', action: { kind: 'href', href: '#/work' } },
      ] } };
    await mount(vi.fn().mockResolvedValue(response));
    expect(homeNeedsModel(stripModel(response))).toMatchObject({ count: 4, state: 'partial', authoritative: true });
    expect([...host.querySelectorAll('ol li')].map((item) => item.textContent)).toEqual(['First', 'Second']);
    expect(host.querySelector('a, .needs-consent')).toBeNull();
    expect(host.textContent).not.toMatch(/Old referral|Unavailable credential|Nonlocal step/);
    expect(host.textContent).toContain('Could not check one source.');
    expect(host.textContent).toContain('2 items were left out because they are the agent’s own work, not requests for you.');
    expect(host.textContent).toContain('Some requests cannot be completed on this device.');
  });

  it('draws a schema 2 legacy row exactly as today, with its link, beside the in-place rows (needs-you-owner-source-adapters §1)', async () => {
    const response = { ok: true, data: { schemaVersion: 2, count: 3, complete: true, items: [
      { title: 'Physical step', action: { kind: 'instructions', steps: ['First'] } },
      { id: 'need:plan:x', title: 'Choose the layout', why: 'Pick a layout', source: 'plans', legacy: true, parser: 'legacy-v1', action: { kind: 'href', href: '#/work/plans?s=needsYou' } },
      { title: 'Not legacy without its parser', legacy: true, action: { kind: 'href', href: '#/elsewhere' } },
    ] } };
    await mount(vi.fn().mockResolvedValue(response));
    const links = [...host.querySelectorAll('a.needs-row')];
    expect(links.map(link => [link.getAttribute('href'), link.querySelector('.needs-title')?.textContent])).toEqual([['#/work/plans?s=needsYou', 'Choose the layout']]);
    expect([...host.querySelectorAll('ol li')].map((item) => item.textContent)).toEqual(['First']);
    expect(host.textContent).not.toContain('Not legacy without its parser');
  });

  describe('two approvals never read the same (observed on the live list, 2026-12-21)', () => {
    const FIXED = 'Approve a card before the agent starts';
    const id = (n: number) => `wc_${String(n).repeat(16)}`;
    const cardRow = (n: number, cardTitle: unknown, over: Record<string, unknown> = {}) => ({
      id: `need:work:${id(n)}`, source: 'workBoard', presentation: 'work-card-approval', title: FIXED, why: 'The agent needs your approval to start this work.',
      detail: { cardTitle, cardRead: `/work-board/cards/${id(n)}` }, action: { kind: 'approval', requestId: `card:${id(n)}:approve:${'a'.repeat(64)}` }, ...over });
    const answerOf = (items: unknown[], schemaVersion = 2) => ({ ok: true, data: { schemaVersion, count: items.length, complete: true, items } });
    const two = answerOf([cardRow(1, 'Add the missing section'), cardRow(2, ' Save fewer duplicate facts ')]);
    const named = ['Approve “Add the missing section”', 'Approve “Save fewer duplicate facts”'];
    const titles = () => [...host.querySelectorAll('.needs-title')].map((t) => t.textContent);

    it('names each card where this device can only open it, and each row opens its own card', async () => {
      await mount(vi.fn().mockResolvedValue(two));
      expect(titles()).toEqual(named);
      expect([...host.querySelectorAll('a.needs-row')].map((a) => a.getAttribute('href'))).toEqual([1, 2].map((n) => `#/work/board?card=${id(n)}`));
    });

    it('names each card where this device can sign it, and signs that card', async () => {
      const approval = vi.fn().mockResolvedValue('cancelled');
      stop = mountNeedsStrip(host, { get: vi.fn().mockResolvedValue(two), open: true, signedAdapters: { approval } });
      await vi.waitFor(() => expect(titles()).toEqual(named));
      (host.querySelectorAll('.needs-consent')[1] as HTMLButtonElement).click();
      expect(approval).toHaveBeenCalledWith(`card:${id(2)}:approve:${'a'.repeat(64)}`, expect.anything());
    });

    it('names the card on the closed line and on Home too', async () => {
      const { compactLine } = await import('../../dashboard/console/needs-strip.js');
      expect(compactLine(stripModel(two))!.first).toBe(named[0]);
      expect(homeNeedsModel(stripModel(two)).rows.map((r: { main: string }) => r.main)).toEqual(named);
    });

    it('a question and a code-owner approval carry their own names; a name is text, never markup', async () => {
      const rows = stripModel(answerOf([
        cardRow(3, 'Monthly report', { presentation: 'work-card-question', action: { kind: 'answer', cardId: id(3) } }),
        { title: 'Approve a change only you can approve', presentation: 'code-owner-approval', detail: { prTitle: 'Tighten the gate', pr: 1, headSha: 'x' }, action: { kind: 'approval', requestId: 'pr:1:x' } },
        { title: 'Another change', presentation: 'code-owner-approval', detail: { prTitle: 'Tighten the gate', pr: 1, headSha: 'x' }, action: { kind: 'approval', requestId: 'pr:2:x' } },
      ])).rows;
      expect(rows.map((r: { title: string }) => r.title)).toEqual(['Answer a question about “Monthly report”', 'Approve “Tighten the gate”', 'Another change']);
      await mount(vi.fn().mockResolvedValue(answerOf([cardRow(4, '<img src=x>')])));
      expect(titles()).toEqual(['Approve “<img src=x>”']);
      expect(host.querySelector('img')).toBeNull();
    });

    it('a row whose name and action are not about the same card is neither named, linked nor signable', async () => {
      const good = cardRow(6, 'Card A');
      const otherCard = { ...good, action: { kind: 'approval', requestId: `card:${id(7)}:approve:${'a'.repeat(64)}` } };
      const otherKind = { ...good, presentation: 'work-card-question' };
      const answerAsApproval = { ...good, action: { kind: 'answer', cardId: id(6) } };
      const question = cardRow(7, 'Card A', { presentation: 'work-card-question', action: { kind: 'answer', cardId: id(7) } });
      const otherDetail = { ...question, detail: { ...question.detail, cardId: id(6) } };
      expect(stripModel(answerOf([{ ...question, detail: { ...question.detail, cardId: id(7) } }])).rows[0].title).toBe('Answer a question about “Card A”');
      const noPresentation = { ...otherCard, presentation: undefined };
      for (const bad of [otherCard, otherKind, answerAsApproval, otherDetail, noPresentation, { ...good, detail: { cardTitle: 'Card A' } }]) {
        expect(stripModel(answerOf([bad])).rows[0].title).toBe(FIXED);
        for (const signedAdapters of [{}, { approval: vi.fn(), answer: vi.fn() }]) {
          stop?.();
          stop = mountNeedsStrip(host, { get: vi.fn().mockResolvedValue(answerOf([good, bad])), open: true, signedAdapters });
          await vi.waitFor(() => expect(titles()).toEqual(['Approve “Card A”']));
          expect(host.textContent).toContain('Some requests cannot be completed on this device.');
        }
      }
    });

    it('keeps the fixed title without a usable name, and leaves today\'s rows and schema 1 alone', () => {
      const only = (row: unknown, version = 2) => stripModel(answerOf([row], version)).rows[0].title;
      for (const bad of [undefined, null, 7, '', '   ']) expect(only(cardRow(5, bad))).toBe(FIXED);
      expect(only(cardRow(5, 'x', { detail: 'text' }))).toBe(FIXED);
      expect(only(cardRow(5, 'x', { presentation: 'toString' }))).toBe(FIXED);
      expect(only(cardRow(5, 'x', { legacy: true, parser: 'legacy-v1', title: 'Today' }))).toBe('Today');
      expect(only(cardRow(5, 'x', { title: 'Schema 1 title' }), 1)).toBe('Schema 1 title');
    });
  });

  it('passes the exact reference to the signed adapter and refreshes a stale request', async () => {
    const current = { ok: true, data: { schemaVersion: 2, count: 1, complete: true,
      items: [{ title: 'Approval', action: { kind: 'approval', requestId: 'exact-request' } }] } };
    const get = vi.fn().mockResolvedValueOnce(current).mockResolvedValueOnce({ ok: true,
      data: { schemaVersion: 2, count: 0, complete: true, items: [] } });
    const approval = vi.fn().mockResolvedValue('stale');
    stop = mountNeedsStrip(host, { get, open: true, signedAdapters: { approval } });
    await Promise.resolve();
    await press('Review approval');
    await Promise.resolve();
    expect(approval).toHaveBeenCalledWith('exact-request', expect.anything());
    expect(get.mock.calls).toEqual([['/needs'], ['/needs']]);
    expect(host.textContent).toContain('This request has changed.');
    expect(host.querySelector('.needs-consent')).toBeNull();
  });

  it('opens action 105, page by page, and reads previous pages without retaining their rows', async () => {
    const get = vi.fn(async path => page(path.endsWith(encodeURIComponent(next)) ? 100 : 0));
    await mount(get);
    expect(host.querySelectorAll('li')).toHaveLength(3);
    await press('Show more needs');
    expect(host.querySelectorAll('li')).toHaveLength(100);
    expect(host.querySelector('.needs-groups')?.getAttribute('tabindex')).toBe('0');
    expect(host.querySelector('.needs-group-heading')?.textContent).toBe('Other requests · 100');
    await press('Next page');
    expect(get).toHaveBeenLastCalledWith('/needs?cursor=' + encodeURIComponent(next));
    expect(host.textContent).toContain('Showing 101–105 of 105');
    expect(host.querySelectorAll('li')).toHaveLength(5);
    host.querySelector<HTMLAnchorElement>(`a[href="${cardHref(105)}"]`)!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(dom.window.location.hash).toBe(cardHref(105));
    await press('Previous page');
    expect(get).toHaveBeenLastCalledWith('/needs?cursor=' + encodeURIComponent(first));
    expect(host.textContent).toContain('Showing 1–100 of 105');
    await press('Show fewer');
    expect(host.querySelectorAll('li')).toHaveLength(3);
  });
  it('focuses the complete grouped region and preserves keyboard scrolling during refresh', async () => {
    const mixed = page();
    mixed.data.items = mixed.data.items.slice(0, 4).map((r, i) => ({ ...r, source: ['health', 'workBoard', 'plans', 'accounts'][i] }));
    mixed.data.count = 4;
    mixed.data.continuation = { start: 0, nextCursor: null, previousCursor: null };
    const get = vi.fn().mockResolvedValue(mixed);
    await mount(get); await press('One more thing needs you. Show it');
    const region = host.querySelector<HTMLElement>('.needs-groups')!;
    expect(document.activeElement).toBe(region);
    expect(region.querySelectorAll('li')).toHaveLength(4);
    region.scrollTop = 100;
    await vi.advanceTimersByTimeAsync(STRIP_REFRESH_MS);
    expect(host.querySelector('.needs-groups')).toBe(region);
    expect(region.scrollTop).toBe(100);
  });
  it('offers retry for a dropped page and starts at the current first page after a stale cursor', async () => {
    const get = vi.fn().mockResolvedValueOnce(page()).mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ok: false, status: 409 }).mockResolvedValueOnce(page());
    await mount(get);
    await press('Show more needs'); await press('Next page');
    expect(host.textContent).toContain('could not be reached');
    await press('Try again');
    expect(get).toHaveBeenLastCalledWith('/needs?cursor=' + encodeURIComponent(next));
    expect(host.textContent).toContain('list changed');
    await press('Reload current list');
    expect(get).toHaveBeenLastCalledWith('/needs');
    expect(host.textContent).toContain('Showing 1–100');
  });
  it('shows the first response even when opening the list put focus on Hide during loading', async () => {
    stop = mountNeedsStrip(host, { get: async () => page(), hrefFor: (a: { href: string }) => a.href, open: false });
    host.querySelector<HTMLButtonElement>('.needs-compact')!.click();
    expect(document.activeElement).toBe(host.querySelector('.needs-close'));
    expect(host.textContent).toContain('Checking what needs you');
    await Promise.resolve();
    expect(host.querySelector('a.needs-row')?.getAttribute('href')).toBe(cardHref(1));
    expect(document.activeElement).toBe(host.querySelector('.needs-heading'));
    expect(host.textContent).not.toContain('Checking what needs you');
  });

  it('reports a failed first read after opening early and retries without another tap', async () => {
    const get = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(page());
    stop = mountNeedsStrip(host, { get, hrefFor: (a: { href: string }) => a.href, open: false });
    host.querySelector<HTMLButtonElement>('.needs-compact')!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(host.textContent).toContain('Could not check what needs you');
    expect(host.textContent).toContain('Try again');
    expect(host.textContent).not.toContain('Checking what needs you');
    await vi.advanceTimersByTimeAsync(STRIP_REFRESH_MS);
    expect(get).toHaveBeenCalledTimes(2);
    expect(host.querySelector('a.needs-row')?.getAttribute('href')).toBe(cardHref(1));
    expect(host.textContent).not.toContain('Try again');
  });

  it('keeps an active action during refresh and clears the list on a denied read', async () => {
    const get = vi.fn().mockResolvedValueOnce(page()).mockResolvedValueOnce(page(100))
      .mockResolvedValueOnce(page(100)).mockResolvedValueOnce({ ok: false, status: 403 });
    await mount(get); await press('Show more needs'); await press('Next page');
    const action = host.querySelector<HTMLAnchorElement>('a')!; action.focus();
    await vi.advanceTimersByTimeAsync(STRIP_REFRESH_MS);
    expect(document.activeElement).toBe(action);
    expect(get).toHaveBeenLastCalledWith('/needs?cursor=' + encodeURIComponent(next));
    await vi.advanceTimersByTimeAsync(STRIP_REFRESH_MS);
    expect(host.querySelector('li')).toBeNull();
    expect(host.textContent).not.toContain('Need 101');
  });
  it('refreshes the second page while its heading has focus and reports expiry while an action has focus', async () => {
    const updated = page(100);
    updated.data.items[0].title = 'Updated need';
    const get = vi.fn().mockResolvedValueOnce(page()).mockResolvedValueOnce(page(100))
      .mockResolvedValueOnce(updated).mockResolvedValueOnce({ ok: false, status: 409 });
    await mount(get); await press('Show more needs'); await press('Next page');
    expect(document.activeElement).toBe(host.querySelector('.needs-heading'));
    await vi.advanceTimersByTimeAsync(STRIP_REFRESH_MS);
    expect(host.textContent).toContain('Updated need');
    expect(document.activeElement).toBe(host.querySelector('.needs-heading'));
    host.querySelector<HTMLAnchorElement>('a')!.focus();
    await vi.advanceTimersByTimeAsync(STRIP_REFRESH_MS);
    expect(host.textContent).toContain('Reload current list');
    expect(host.querySelector('a')).toBeNull();
    expect(document.activeElement).toBe(host.querySelector('.needs-heading'));
  });
  it('ignores stale navigation after remount and rejects skipped ranges', async () => {
    let resolve!: (value: ReturnType<typeof page>) => void;
    const get = vi.fn().mockResolvedValueOnce(page()).mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    await mount(get); await press('Show more needs'); await press('Next page');
    await mount(vi.fn().mockResolvedValueOnce(page()).mockResolvedValueOnce(page(99)));
    resolve(page(100)); await Promise.resolve();
    expect(host.querySelectorAll('li')).toHaveLength(3);
    await press('Show more needs'); await press('Next page');
    expect(host.textContent).toContain('page could not be read');
    expect(host.querySelector('li')).toBeNull();
  });
});

describe('the Needs-you strip is one calm line until opened (Justin, 2026-11-20)', () => {
  let dom: JSDOM, host: HTMLElement, stop: () => void;
  beforeEach(() => {
    dom = new JSDOM('<section></section>', { pretendToBeVisual: true, url: 'https://example.test/' });
    vi.stubGlobal('document', dom.window.document);
    host = document.querySelector('section')!;
  });
  afterEach(() => { stop?.(); dom.window.close(); vi.unstubAllGlobals(); });
  const answer = (over: Record<string, unknown> = {}) => ({ ok: true, data: { complete: false, count: 12, couldNotCheck: ['accounts on M5 Pro'],
    items: [{ id: 'a', title: 'Rebuild any machine in one step', why: 'Waiting for your OK', tone: 'attn', action: { kind: 'href', href: '#/work/plans' } },
      { id: 'b', title: 'Second', why: '', tone: 'attn', action: { kind: 'href', href: '#/x' } }], ...over } });
  const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); };

  it('closed: separate list button and title link with the dot, "Needs you · 12+", the first need, and no list or could-not-check prose', async () => {
    stop = mountNeedsStrip(host, { get: async () => answer(), hrefFor: (a: { href: string }) => a.href, open: false });
    await settle();
    const line = host.querySelector('button.needs-compact')!;
    expect(line.getAttribute('aria-expanded')).toBe('false');
    expect(line.querySelector('a')).toBeNull();
    expect(host.querySelector('a.needs-compact-first')?.getAttribute('href')).toBe('#/work/plans');
    expect(host.querySelector('.needs-compact-label')!.textContent).toBe('Needs you · 12+');
    expect(host.querySelector('.needs-compact-first')!.textContent).toBe('Rebuild any machine in one step');
    expect(host.querySelector('.needs-rows')).toBeNull();
    expect(host.textContent).not.toContain('Could not check');
  });
  it('restores a focused collapsed Inbox link only for the same request and destination', async () => {
    vi.useFakeTimers();
    try {
      let id = 'a', href = '#/work/plans';
      const get = vi.fn(async () => answer({ complete: true, count: 1,
        items: [{ id, title: 'Plan failed', action: { kind: 'href', href } }] }));
      stop = mountNeedsStrip(host, { get, hrefFor: (a: { href: string }) => a.href, open: false });
      setInboxMode(host, true);
      await vi.advanceTimersByTimeAsync(0);
      host.querySelector<HTMLButtonElement>('.needs-close')!.click();
      const link = () => host.querySelector<HTMLAnchorElement>('a.needs-compact-first')!;
      expect(link()?.getAttribute('href')).toBe(href);
      link().focus();
      await vi.advanceTimersByTimeAsync(STRIP_REFRESH_MS);
      expect(document.activeElement).toBe(link());
      id = 'b';
      await vi.advanceTimersByTimeAsync(STRIP_REFRESH_MS);
      expect(document.activeElement).toBe(host.querySelector('button.needs-compact'));
      expect(link()?.getAttribute('href')).toBe(href);
      link().focus();
      href = '#/work/board';
      await vi.advanceTimersByTimeAsync(STRIP_REFRESH_MS);
      expect(link().getAttribute('href')).toBe(href);
      expect(document.activeElement).toBe(host.querySelector('button.needs-compact'));
    } finally {
      stop?.();
      vi.useRealTimers();
    }
  });

  it('keeps a title without a destination in the list button', async () => {
    stop = mountNeedsStrip(host, { get: async () => answer(), hrefFor: () => null, open: false });
    await settle();
    expect(host.querySelector('a')).toBeNull();
    expect(host.querySelector('button.needs-compact .needs-compact-first')?.textContent).toBe('Rebuild any machine in one step');
  });
  it.each([true, false])('links only the first visible request after filtering (instructions first %s)', async (instructionsFirst) => {
    const mismatch = { title: 'Wrong card', presentation: 'work-card-question', source: 'workBoard',
      action: { kind: 'answer', cardId: 'wc_1111111111111111' }, detail: { cardRead: '/work-board/cards/wc_2222222222222222' } };
    const instruction = { title: 'Choose a time', action: { kind: 'instructions', steps: ['Open the calendar'] } };
    const href = '#/work/board?card=wc_0123456789abcdef';
    const failure = { title: 'Garden backup failed', legacy: true, parser: 'legacy-v1', action: { kind: 'href', href } };
    const items = [mismatch, ...(instructionsFirst ? [instruction, failure] : [failure, instruction])];
    stop = mountNeedsStrip(host, { get: async () => answer({ schemaVersion: 2, items, count: 3 }),
      hrefFor: (a: { href: string }) => a.href, open: false });
    await settle();
    expect(host.querySelector('.needs-compact-first')?.textContent).toBe(instructionsFirst ? instruction.title : failure.title);
    expect(host.querySelector('a')?.getAttribute('href')).toBe(instructionsFirst ? undefined : href);
    expect(host.textContent).not.toContain('Wrong card');
  });
  it('opening shows the full list and the could-not-check line; Hide closes it again', async () => {
    stop = mountNeedsStrip(host, { get: async () => answer(), hrefFor: (a: { href: string }) => a.href, open: false });
    await settle();
    (host.querySelector('button.needs-compact') as HTMLButtonElement).click();
    expect(host.querySelectorAll('.needs-rows li')).toHaveLength(2);
    expect(host.textContent).toContain('Could not check accounts on M5 Pro.');
    (host.querySelector('button.needs-close') as HTMLButtonElement).click();
    expect(host.querySelector('button.needs-compact')).not.toBeNull();
  });
  it('compactLine covers loading, a failed read and an incomplete zero', async () => {
    const { compactLine, stripModel } = await import('../../dashboard/console/needs-strip.js');
    expect(compactLine(stripModel(null))!.label).toBe('Checking what needs you…');
    expect(compactLine(stripModel({ ok: false, reason: 'x' }))!.label).toBe('Could not check what needs you');
    expect(compactLine(stripModel({ ok: true, data: { complete: false, count: 0, items: [], couldNotCheck: ['a'] } }))!.label).toBe('Needs you · ?');
    expect(compactLine(stripModel({ ok: true, data: { complete: true, count: 0, items: [], couldNotCheck: [] } }))).toBeNull();
  });
});
