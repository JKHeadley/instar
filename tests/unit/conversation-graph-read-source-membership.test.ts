import { expect, it } from 'vitest';
import { ConversationGraphRuntimeReadSource } from '../../src/server/ConversationGraphReadSource.js';

it('passes the response registry keys through to the membership it was given', () => {
  const calls: unknown[][] = [];
  const source = new ConversationGraphRuntimeReadSource({} as never, {} as never, {
    treeProjectMembership: (refs, registry) => { calls.push([refs, registry]); return new Map(); },
  });
  const registry = new Set(['telegram:5']);
  expect(source.treeProjectMembership([], registry)).toEqual(new Map());
  expect(calls).toEqual([[[], registry]]);
  expect(new ConversationGraphRuntimeReadSource({} as never, {} as never).treeProjectMembership([], registry)).toBeNull();
});
