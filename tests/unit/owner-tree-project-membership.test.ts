import { expect, it } from 'vitest';
import { nodeKey, type ConversationRef } from '../../src/core/conversationGraph.js';
import { ownerTreeProjectMembership } from '../../src/core/ownerTreeProjectMembership.js';

const topic = (topicId: number): ConversationRef => ({ kind: 'conversation', platform: 'telegram', chatId: '-100123', topicId });

it('classifies confirmed ancestry and explicit roots while withholding missing or invisible evidence', () => {
  const app: ConversationRef = { kind: 'conversation', platform: 'app', conversationKey: '8dd76d04-3e1d-4784-9f9e-d70635910f3c' };
  const refs = [...[1, 2, 3, 4, 5, 6].map(topic), app];
  const snapshot = {
    version: 'test', complete: true, confirmedProjects: new Set(['telegram:1']),
    parents: new Map<string, string | null>([
      ['telegram:2', 'telegram:1'], ['telegram:3', 'telegram:2'], ['telegram:4', null],
      ['telegram:5', 'telegram:99'],
    ]),
  };
  expect(ownerTreeProjectMembership(refs, snapshot)).toEqual(new Map([
    [nodeKey(topic(1)), 'telegram:1'], [nodeKey(topic(2)), { projectConversationKey: 'telegram:1', parentNodeKey: nodeKey(topic(1)) }],
    [nodeKey(topic(3)), { projectConversationKey: 'telegram:1', parentNodeKey: nodeKey(topic(2)) }],
    [nodeKey(topic(4)), null], [nodeKey(topic(6)), null],
  ]));
  expect(ownerTreeProjectMembership(refs, { ...snapshot, complete: false })).toBeNull();
});

it('places a chat nested under a non-project root, such as the Chief of Staff topic, outside every project', () => {
  const app = (conversationKey: string): ConversationRef => ({ kind: 'conversation', platform: 'app', conversationKey });
  const chief = topic(10), child = topic(11), grandchild = topic(12), appUnderChild = app('0f1e2d3c-4b5a-6978-8a9b-acbdcedf0011');
  const unrecordedTop = topic(20), underUnrecorded = topic(21), underInvisible = topic(30);
  const refs = [chief, child, grandchild, appUnderChild, unrecordedTop, underUnrecorded, underInvisible];
  const snapshot = {
    version: 'test', complete: true, confirmedProjects: new Set<string>(),
    parents: new Map<string, string | null>([
      ['telegram:10', null], ['telegram:11', 'telegram:10'], ['telegram:12', 'telegram:11'],
      ['app:0f1e2d3c-4b5a-6978-8a9b-acbdcedf0011', 'telegram:11'],
      ['telegram:21', 'telegram:20'], ['telegram:30', 'telegram:99'],
    ]),
  };
  expect(ownerTreeProjectMembership(refs, snapshot)).toEqual(new Map([
    [nodeKey(chief), null], [nodeKey(child), null], [nodeKey(grandchild), null], [nodeKey(appUnderChild), null],
    [nodeKey(unrecordedTop), null], [nodeKey(underUnrecorded), null],
  ]));
});

it('treats a projects-registry key as a project, with or without Chief of Staff tracking', () => {
  const refs = [topic(40), topic(41), topic(42)];
  const snapshot = { version: 'test', complete: true, confirmedProjects: new Set<string>(),
    parents: new Map<string, string | null>([['telegram:41', 'telegram:40']]) };
  expect(ownerTreeProjectMembership(refs, snapshot, new Set(['telegram:40']))).toEqual(new Map([
    [nodeKey(topic(40)), 'telegram:40'], [nodeKey(topic(41)), { projectConversationKey: 'telegram:40', parentNodeKey: nodeKey(topic(40)) }],
    [nodeKey(topic(42)), null],
  ]));
  expect(ownerTreeProjectMembership(refs, snapshot).get(nodeKey(topic(40)))).toBeNull();
  expect(ownerTreeProjectMembership(refs, { ...snapshot, complete: false }, new Set(['telegram:40']))).toBeNull();
});

it('lets a tracked project up the chain win, and keeps a registry project under a hidden parent as its own, without a hint', () => {
  // 50 tracked; 51 registry under 50; 52 under 51. 60 registry under a parent this reader does not see; 61 under 60; 62 no project, same parent.
  const refs = [topic(50), topic(51), topic(52), topic(60), topic(61), topic(62)];
  const snapshot = { version: 'test', complete: true, confirmedProjects: new Set(['telegram:50']),
    parents: new Map<string, string | null>([['telegram:51', 'telegram:50'], ['telegram:52', 'telegram:51'],
      ['telegram:60', 'telegram:99'], ['telegram:61', 'telegram:60'], ['telegram:62', 'telegram:99']]) };
  const result = ownerTreeProjectMembership(refs, snapshot, new Set(['telegram:51', 'telegram:60']));
  expect(result?.get(nodeKey(topic(51)))).toEqual({ projectConversationKey: 'telegram:50', parentNodeKey: nodeKey(topic(50)) });
  expect(result?.get(nodeKey(topic(52)))).toEqual({ projectConversationKey: 'telegram:50', parentNodeKey: nodeKey(topic(51)) });
  expect(result?.get(nodeKey(topic(60)))).toBe('telegram:60');
  expect(result?.get(nodeKey(topic(61)))).toEqual({ projectConversationKey: 'telegram:60', parentNodeKey: nodeKey(topic(60)) });
  expect(result?.has(nodeKey(topic(62)))).toBe(false);
  expect(JSON.stringify([...result!])).not.toContain('99');
});

it('nests a registry project under the project its own ancestry reaches', () => {
  // 90 and 91 registry, 91 under 90; 92 under 91.
  const refs = [topic(90), topic(91), topic(92)];
  const snapshot = { version: 'test', complete: true, confirmedProjects: new Set<string>(),
    parents: new Map<string, string | null>([['telegram:91', 'telegram:90'], ['telegram:92', 'telegram:91']]) };
  const result = ownerTreeProjectMembership(refs, snapshot, new Set(['telegram:90', 'telegram:91']));
  expect(result?.get(nodeKey(topic(90)))).toBe('telegram:90');
  expect(result?.get(nodeKey(topic(91)))).toEqual({ projectConversationKey: 'telegram:90', parentNodeKey: nodeKey(topic(90)) });
  // 92 sits under 91 inside 90: it belongs to 90, nested below 91 (whose own row the read model folds in).
  expect(result?.get(nodeKey(topic(92)))).toEqual({ projectConversationKey: 'telegram:90', parentNodeKey: nodeKey(topic(91)) });
});
