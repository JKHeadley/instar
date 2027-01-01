import { describe, expect, it } from 'vitest';
import { buildThroughputSeries, pacificDay } from '../../src/server/throughputRoutes.js';

/** Lets a mock write whole changes: the list then comes without lines, and lines are answered by id. */
const linesApart = (graphql: (query: string, variables: Record<string, unknown>) => Promise<{ search: { nodes: any[]; [key: string]: unknown } }>) => {
  const lines = new Map();
  return async (query: string, variables: Record<string, unknown>) => {
    if (Array.isArray(variables.ids)) return { nodes: variables.ids.map(id => lines.get(id)) };
    const answer = await graphql(query, variables);
    if (query.includes('additions')) return answer;
    const nodes = answer.search.nodes.map(({ additions, deletions, ...pr }) => {
      const id = `PR_${pr.number}`;
      lines.set(id, { id, additions, deletions });
      return { ...pr, id };
    });
    return { search: { ...answer.search, nodes } };
  };
};

describe('throughput series contract', () => {
  it('computes prototype-compatible author metrics and index', async () => {
    const graphql = async () => ({
      search: {
        issueCount: 2,
        nodes: [
          {
            number: 1, title: 'Feature', author: { login: 'JKHeadley' },
            createdAt: '2026-07-20T12:00:00Z', mergedAt: '2026-07-21T12:00:00Z',
            additions: 80, deletions: 20,
            reviews: { nodes: [{ state: 'CHANGES_REQUESTED' }] },
            commits: { totalCount: 3 },
          },
          {
            number: 2, title: 'Revert fix', author: { login: 'EchoOfDawn' },
            createdAt: '2026-07-22T00:00:00Z', mergedAt: '2026-07-22T12:00:00Z',
            additions: 10, deletions: 10,
            reviews: { nodes: [] },
            commits: { totalCount: 1 },
          },
        ],
        pageInfo: { hasNextPage: false, endCursor: null },
      },
    });
    const result = await buildThroughputSeries({
      days: 7,
      now: new Date('2026-07-24T00:00:00Z'),
      graphql: linesApart(graphql),
    });
    expect(result.rows[0].authors.codey).toMatchObject({ merges: 1, medianLatencyH: 24, reworkLoops: 1, medianPushIters: 3, medianLoc: 100 });
    expect(result.rows[1].authors.echo).toMatchObject({ merges: 1, medianLatencyH: 12, reverts: 1 });
    expect(result.rows.map(r => r.team.index)).toEqual([55, 59.9]);
    expect(result.weights).toEqual({ velocity: .4, speed: .2, quality: .25, output: .15 });
  });

  it('paginates the direct GraphQL search without a gh subprocess', async () => {
    const cursors: Array<string | null> = [];
    const graphql = async (_query: string, variables: Record<string, unknown>) => {
      if (String(variables.query).includes('..') && !String(variables.query).includes('merged:2026-07-22')) {
        return { search: { issueCount: 0, nodes: [], pageInfo: { hasNextPage: false } } };
      }
      cursors.push((variables.cursor as string | null) ?? null);
      return variables.cursor == null
        ? {
            search: {
              issueCount: 1,
              nodes: [],
              pageInfo: { hasNextPage: true, endCursor: 'page-2' },
            },
          }
        : {
            search: {
              issueCount: 1,
              nodes: [{
                number: 3, title: 'Feature', author: { login: 'JKHeadley' },
                createdAt: '2026-07-22T00:00:00Z', mergedAt: '2026-07-23T00:00:00Z',
                additions: 1, deletions: 1, reviews: { nodes: [] }, commits: { totalCount: 1 },
              }],
              pageInfo: { hasNextPage: false, endCursor: null },
            },
          };
    };
    const result = await buildThroughputSeries({
      days: 7,
      now: new Date('2026-07-24T00:00:00Z'),
      graphql: linesApart(graphql),
    });
    expect(cursors).toEqual([null, 'page-2']);
    expect(result.rows).toHaveLength(1);
  });

  it('fails closed when GitHub Search reports more than its 1,000-result API cap', async () => {
    await expect(buildThroughputSeries({
      days: 30,
      now: new Date('2026-07-24T00:00:00Z'),
      graphql: async () => ({
        search: {
          issueCount: 1_001,
          nodes: [],
          pageInfo: { hasNextPage: true, endCursor: 'opaque' },
        },
      }),
    })).rejects.toThrow('github-throughput-result-cap-exceeded');
  });

  it('fails closed when the fetched node count does not match issueCount', async () => {
    await expect(buildThroughputSeries({
      days: 7,
      now: new Date('2026-07-24T00:00:00Z'),
      graphql: async () => ({
        search: {
          issueCount: 1,
          nodes: [],
          pageInfo: { hasNextPage: false, endCursor: null },
        },
      }),
    })).rejects.toThrow('github-throughput-result-truncated');
  });
});

describe('Pacific throughput day', () => {
  it('uses PDT around the summer UTC boundary', () => {
    expect(pacificDay('2026-07-01T06:59:59Z')).toBe('2026-06-30');
    expect(pacificDay('2026-07-01T07:00:00Z')).toBe('2026-07-01');
  });

  it('uses PST around the winter UTC boundary', () => {
    expect(pacificDay('2026-01-01T07:59:59Z')).toBe('2025-12-31');
    expect(pacificDay('2026-01-01T08:00:00Z')).toBe('2026-01-01');
  });
});

describe('Pacific calendar searches', () => {
  it('counts thirty dates above the search cap including a four-page day', async () => {
    const queries: string[] = [];
    const graphql = async (_: string, { query, cursor }: Record<string, unknown>) => {
      queries.push(String(query));
      const day = /merged:([\d-]+)T/.exec(String(query))?.[1];
      // A search over the whole window finds them all, as at GitHub, and gives out the first 1,000 only.
      const issueCount = !day ? 1452 : day === '2024-03-10' ? 350 : 38;
      const given = Math.min(issueCount, 1000);
      const start = Number(cursor);
      const nodes = Array.from({ length: Math.min(100, given - start) }, (_, i) => ({
        number: Number((day ?? '2024-03-30').slice(-2)) * 400 + start + i, title: 'Change',
        mergedAt: (day ?? '2024-03-30') + 'T18:00:00Z', createdAt: (day ?? '2024-03-30') + 'T17:00:00Z', additions: 2, deletions: 1,
      }));
      return { search: { issueCount, nodes, pageInfo: { hasNextPage: start + 100 < given, endCursor: String(start + 100) } } };
    };
    const result = await buildThroughputSeries({ days: 30, now: new Date('2024-03-30T22:00:00Z'), graphql: linesApart(graphql) })
      .catch(() => ({ rows: [] as Array<{ team: { merges: number } }> })); // refused: no change is counted
    expect(result.rows.reduce((n, r) => n + r.team.merges, 0)).toBe(1452);
    expect(queries).toHaveLength(33);
    expect(queries.some(q => q.includes('2024-03-10T08:00:00Z..2024-03-11T06:59:59Z'))).toBe(true);
    expect(result.rows).toHaveLength(30);
    expect(result.rows[9].team.merges).toBe(350);
  });

  it('shares simultaneous reads but recounts today and closes it an hour after midnight', async () => {
    const reads = { days: new Map(), lines: new Map() };
    reads.days.set('2024-11-02', Promise.resolve([])); // Old unversioned calendar entry.
    let calls = 0;
    const graphql = async () => {
      calls++;
      return { search: { issueCount: 0, nodes: [], pageInfo: { hasNextPage: false } } };
    };
    const load = (iso = '2024-11-04T07:59:00Z') => {
      const options = { days: 7 as const, now: new Date(iso), graphql, reads };
      return buildThroughputSeries(options);
    };
    await Promise.all([load(), load()]);
    expect(calls).toBe(7);
    await load();
    expect(calls).toBe(8);
    await load('2024-11-04T08:01:00Z');
    expect(calls).toBe(10);
    await load('2024-11-04T08:02:00Z'); // GitHub may still lag: yesterday is asked again.
    expect(calls).toBe(12);
    await load('2024-11-04T09:01:00Z');
    expect(calls).toBe(14);
    await load('2024-11-04T09:02:00Z'); // Now yesterday is kept.
    expect(calls).toBe(15);
  });

  const busyDay = (count: () => number, asked: string[][], fails: (ids: string[]) => boolean = () => false) => {
    const lists: string[] = [];
    const graphql = async (query: string, { query: range, cursor, ids }: Record<string, unknown>) => {
      if (Array.isArray(ids)) {
        asked.push(ids);
        if (fails(ids)) throw new Error('gateway');
        return { nodes: ids.map(id => ({ id, additions: 3, deletions: 1 })) };
      }
      lists.push(query);
      const day = /merged:([\d-]+)T/.exec(String(range))?.[1];
      const total = day === '2024-03-29' ? count() : day === '2024-03-28' ? 2 : 0;
      const start = Number(cursor);
      const nodes = Array.from({ length: Math.min(100, total - start) }, (_, i) => ({
        id: `${day}-${start + i}`, number: Number(day!.slice(-2)) * 400 + start + i, title: 'Change',
        mergedAt: day + 'T18:00:00Z', createdAt: day + 'T17:00:00Z',
      }));
      return { search: { issueCount: total, nodes, pageInfo: { hasNextPage: start + 100 < total, endCursor: String(start + 100) } } };
    };
    return { lists, graphql };
  };

  it('asks lines apart from the list, in batches of 25, and only once for each change', async () => {
    const asked: string[][] = [];
    let count = 130;
    const { lists, graphql } = busyDay(() => count, asked);
    const reads = { days: new Map(), lines: new Map() };
    const load = () => buildThroughputSeries({ days: 7, now: new Date('2024-03-29T22:00:00Z'), graphql, reads });
    const first = await load();
    expect(lists.filter(query => /additions|deletions/.test(query))).toEqual([]);
    expect(first.missingDays).toEqual([]);
    expect(first.rows.map(row => [row.day, row.team.merges, row.team.dayLoc])).toEqual([['2024-03-28', 2, 8], ['2024-03-29', 130, 520]]);
    expect(asked.map(ids => ids.length).sort((a, b) => a - b)).toEqual([2, 5, 25, 25, 25, 25, 25]);
    asked.length = 0;
    count = 132;
    expect((await load()).rows[1].team.merges).toBe(132);
    expect(asked).toEqual([['2024-03-29-130', '2024-03-29-131']]);
  });

  it('never counts a date it names missing, also when another opening fills it meanwhile', async () => {
    let release = () => undefined as void;
    const waits = new Promise<void>(resolve => { release = resolve; });
    let failures = 0;
    const { graphql: answer } = busyDay(() => 3, []);
    const graphql = async (query: string, variables: Record<string, unknown>) => {
      const id = Array.isArray(variables.ids) ? String(variables.ids[0]) : '';
      if (id.startsWith('2024-03-28')) await waits;
      if (id.startsWith('2024-03-29') && ++failures <= 2) throw new Error('gateway');
      return answer(query, variables);
    };
    const reads = { days: new Map(), lines: new Map() };
    const load = () => buildThroughputSeries({ days: 7, now: new Date('2024-03-29T22:00:00Z'), graphql, reads });
    const settle = () => new Promise(resolve => setTimeout(resolve, 5));
    const first = load();
    await settle();
    expect(failures).toBe(2);
    const second = load();
    await settle();
    expect(failures).toBe(3);
    release();
    const [a, b] = await Promise.all([first, second]);
    expect([a.missingDays, a.rows.map(row => row.day)]).toEqual([['2024-03-29'], ['2024-03-28']]);
    expect([b.missingDays, b.rows.map(row => row.day)]).toEqual([[], ['2024-03-28', '2024-03-29']]);
  });

  it('names a day whose lines failed twice, keeps the other days and asks only the rest next time', async () => {
    const asked: string[][] = [];
    let broken = true;
    const { graphql } = busyDay(() => 60, asked, ids => broken && ids.includes('2024-03-29-30'));
    const reads = { days: new Map(), lines: new Map() };
    const load = () => buildThroughputSeries({ days: 7, now: new Date('2024-03-29T22:00:00Z'), graphql, reads });
    const first = await load();
    expect(first.missingDays).toEqual(['2024-03-29']);
    expect(first.rows.map(row => row.day)).toEqual(['2024-03-28']);
    expect(asked.filter(ids => ids.includes('2024-03-29-30'))).toHaveLength(2);
    asked.length = 0;
    broken = false;
    const next = await load();
    expect(next.missingDays).toEqual([]);
    expect(next.rows[1].team.dayLoc).toBe(240);
    expect(asked.map(ids => ids.length)).toEqual([25]);
  });
});
