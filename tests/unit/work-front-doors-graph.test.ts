import { describe, it, expect } from 'vitest';
import { cosConversationRef, cardPlacementsFromBoard, mergeTreeProjects, projectSuggestionSources, registryTreeProjects } from '../../src/core/workFrontDoorsGraph.js';
import * as frontDoors from '../../src/core/workFrontDoorsGraph.js';
import { nodeKey } from '../../src/core/conversationGraph.js';

describe('cosConversationRef', () => {
  it('maps telegram and app keys; telegram needs the chat id; other kinds have no ref yet', () => {
    expect(cosConversationRef('telegram:142909', '-1001')).toEqual({ kind: 'conversation', platform: 'telegram', chatId: '-1001', topicId: 142909 });
    expect(cosConversationRef('telegram:142909', '')).toBeNull();
    expect(cosConversationRef('app:a930b2a4-5276-4540-b0a0-59fbbb3606ac', '')).toEqual({ kind: 'conversation', platform: 'app', conversationKey: 'a930b2a4-5276-4540-b0a0-59fbbb3606ac' });
    expect(cosConversationRef('slack:C1:123.4', '-1001')).toBeNull();
    expect(cosConversationRef('telegram:abc', '-1001')).toBeNull();
  });
});

describe('cardPlacementsFromBoard', () => {
  const card = (status: string, projectKey: string | null, created = true) => ({ status, card: { created, projectKey, conversationKey: `conv-${status}-${projectKey ?? 'none'}` } });
  const board = (views: Record<string, ReturnType<typeof card> | null>) => ({ cardIds: () => Object.keys(views), view: (id: string) => views[id] ?? null });

  it('excludes hidden internal card placements without changing the stored cards',()=>{
    const data=board({a:card('with-agent','telegram:5'),b:card('held','telegram:5')});
    const result=cardPlacementsFromBoard(data,'-1001',key=>key!=='conv-with-agent-telegram:5');
    expect(result.map(x=>x.card)).toEqual([{kind:'conversation',platform:'app',conversationKey:'conv-held-telegram:5'}]);
    expect(data.cardIds()).toEqual(['a','b']);
  });
  it('lists each open card with a project; done, archived, removed, uncreated and projectless cards drop off', () => {
    const out = cardPlacementsFromBoard(board({
      a: card('needs-approval', 'telegram:5'), b: card('done', 'telegram:5'), c: card('archived', 'telegram:5'), d: card('removed', 'telegram:5'),
      e: card('held', null), f: card('parked', 'app:proj-1'), g: card('needs-approval', 'telegram:5', false), h: null, i: card('claims-done', 'slack:C1:1'),
    }), '-1001');
    expect(out).toEqual([
      { card: { kind: 'conversation', platform: 'app', conversationKey: 'conv-needs-approval-telegram:5' }, project: { kind: 'conversation', platform: 'telegram', chatId: '-1001', topicId: 5 } },
      { card: { kind: 'conversation', platform: 'app', conversationKey: 'conv-parked-app:proj-1' }, project: { kind: 'conversation', platform: 'app', conversationKey: 'proj-1' } },
    ]);
  });
});

describe('projectSuggestionSources', () => {
  it('each bound project with its graph key and its tree children; unmapped projects and children are skipped', () => {
    const loop = {
      projectsSummary: () => [{ conversationKey: 'telegram:42', title: 'Ship the thing' }, { conversationKey: 'slack:C1:1', title: 'Slack one' }],
      tree: () => new Map([
        ['telegram:43', { conversationKey: 'telegram:43', parentConversationKey: 'telegram:42' }],
        ['slack:C2:9', { conversationKey: 'slack:C2:9', parentConversationKey: 'telegram:42' }],
        ['telegram:50', { conversationKey: 'telegram:50', parentConversationKey: null }],
        ['telegram:44', { conversationKey: 'telegram:44', parentConversationKey: 'telegram:42', importBatch: 'garden' }], // the agent's own placement
      ]),
    };
    const out = projectSuggestionSources(loop, '-1001');
    expect(out).toHaveLength(1);
    expect(out[0].title).toBe('Ship the thing');
    expect(out[0].key).toBe(nodeKey({ kind: 'conversation', platform: 'telegram', chatId: '-1001', topicId: 42 }));
    expect(out[0].children.map((c) => (c.ref as { topicId: number }).topicId)).toEqual([43]);
  });
});

describe('projectParentChats', () => {
  const p = (id: string, telegramTopicId: number | undefined, parentProjectId?: string, status = 'active') => ({ id, title: id, kind: 'project', status, telegramTopicId, parentProjectId });
  it('names the parent chat only where the open projects of a chat agree on one open parent elsewhere', () => {
    const rows = [p('orchard', 10), p('apples', 11, 'orchard'), p('pears', 11, 'orchard', 'paused'), p('plums', 12, 'apples'),
      p('hedge', 10, 'orchard'), // in its parent's own chat
      p('pond', 20, 'orchard'), p('frogs', 20), // one chat, two different words
      p('fence', 21, 'orchard'), p('gate', 21, 'apples'),
      p('shed', 22, 'nowhere'), p('barn', 23, 'closed'), p('closed', 24, undefined, 'completed'), p('roof', 25, 'nochat'), p('nochat', undefined),
      p('hen', 30, 'egg'), p('egg', 31, 'hen'), p('chick', 32, 'hen'), // a circle, and what hangs on it
      p('twin', 40, 'orchard'), p('twin', 41, 'orchard'), p('lamb', 41, 'orchard'), p('calf', 42, 'twin'), p('done', 43, 'orchard', 'completed'), { ...p('goal', 44, 'orchard'), kind: 'initiative' }];
    expect(frontDoors.projectParentChats?.(rows)).toEqual(new Map([['telegram:11', 'telegram:10'], ['telegram:12', 'telegram:11']]));
  });
});

describe('registryTreeProjects', () => {
  const tg = (topicId: number) => ({ kind: 'conversation' as const, platform: 'telegram' as const, chatId: '-1001', topicId });
  it('keeps active projects bound to one Telegram topic, and leaves out the rest', () => {
    const rows = [
      { kind: 'project', status: 'active', title: 'Disk space', telegramTopicId: '140571' },
      { kind: 'project', status: 'active', title: 'Numeric id', telegramTopicId: 150870 },
      { kind: 'project', status: 'archived', title: 'Old', telegramTopicId: '146872' },
      { kind: 'project', status: 'paused', title: 'Paused', telegramTopicId: '149815' },
      { kind: 'project', status: 'active', title: 'No topic' },
      { kind: 'task', status: 'active', title: 'A task', telegramTopicId: '5000' },
      { kind: 'project', status: 'active', title: 'Rebuild', telegramTopicId: '145840' },
      { kind: 'project', status: 'active', title: 'Takeover', telegramTopicId: '145840' },
      { kind: 'project', status: 'active', title: 'Chief of Staff', telegramTopicId: '141385' },
      { kind: 'project', status: 'active', title: 'Bad id', telegramTopicId: '12a' },
      { kind: 'project', status: 'active', title: '   ', telegramTopicId: '6000' },
    ];
    expect(registryTreeProjects(rows, '-1001', 141385)).toEqual([
      { ref: tg(140571), title: 'Disk space', conversationKey: 'telegram:140571', source: 'registry' },
      { ref: tg(150870), title: 'Numeric id', conversationKey: 'telegram:150870', source: 'registry' },
    ]);
    expect(registryTreeProjects(rows, '')).toEqual([]);
  });
  it('a goal linked under another active project of its topic is no second project', () => {
    const goal = (id: string, over: Record<string, unknown> = {}) => ({ kind: 'project', status: 'active', id, title: id, telegramTopicId: '42', ...over });
    const titles = (...rows: Array<Record<string, unknown>>) => registryTreeProjects(rows, '-1001').map((p) => p.title);
    expect(titles(goal('harbour'), goal('lights', { parentProjectId: 'harbour' }))).toEqual(['harbour']);
    // With the parent finished, or in another topic, the goal stands for itself.
    expect(titles(goal('harbour', { status: 'completed' }), goal('lights', { parentProjectId: 'harbour' }))).toEqual(['lights']);
    expect(titles(goal('harbour', { telegramTopicId: '43' }), goal('lights', { parentProjectId: 'harbour' }))).toEqual(['harbour', 'lights']);
  });
  it('merges after the tracked projects, adding only conversations they do not hold', () => {
    const tracked = [{ conversationKey: 'telegram:1', title: 'Tracked' }];
    const registry = [{ conversationKey: 'telegram:1', title: 'Registry copy' }, { conversationKey: 'telegram:2', title: 'New' }, { conversationKey: 'telegram:2', title: 'Dup' }];
    expect(mergeTreeProjects(tracked, registry)).toEqual([{ conversationKey: 'telegram:1', title: 'Tracked' }, { conversationKey: 'telegram:2', title: 'New' }]);
  });
});
