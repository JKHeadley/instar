/** What counts as "given" to a session, for both kinds of record. Every address here is invented. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { linksToCheck, ownLinkDomains, unseenLinkHint } from '../../src/core/unseenLinks.js';

const LINK = 'https://seeds.example.org/spring';
const codex = (payload: unknown) => ({ type: 'response_item', payload });

describe('the addresses a session was given', () => {
  let dir: string;
  beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unseen-links-')); });
  afterAll(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'unseen-links-fixture' }));
  const hint = async (rows: unknown[], text = `See ${LINK}.`) => {
    const record = path.join(dir, 'record.jsonl');
    fs.writeFileSync(record, rows.map((r) => JSON.stringify(r)).join('\n'));
    return (await unseenLinkHint(text, { own: [], settled: new Set(), record: () => record }))?.links ?? null;
  };

  it.each<[string, unknown[], string[] | null]>([
    ['its own call gives nothing', [codex({ type: 'function_call', arguments: `open ${LINK}` })], [LINK]],
    ['its own words give nothing', [codex({ type: 'message', role: 'assistant', content: LINK })], [LINK]],
    ['a longer address is another one', [codex({ type: 'function_call_output', output: `${LINK}-list` })], [LINK]],
    ['an earlier hand-back of this hint gives nothing', [{ type: 'user', message: { content: `B31_UNSEEN_LINK ${LINK}` } }], [LINK]],
    ['a tool result gives it', [codex({ type: 'function_call_output', output: `line\n${LINK}\nnext` })], null],
    ['a slash at the end makes no other address', [codex({ type: 'function_call_output', output: `${LINK}/` })], null],
    ['a message to it gives it', [codex({ type: 'message', role: 'user', content: [{ text: `Use ${LINK}!` }] })], null],
    ['a message typed while it worked gives it', [{ type: 'attachment', attachment: { prompt: `Use ${LINK}` } }], null],
    ['a web search whose results are not kept leaves it open', [codex({ type: 'web_search_call' })], null],
  ])('%s', async (_name, rows, expected) => { expect(await hint(rows)).toEqual(expected); });

  it('leaves out familiar services and the agent\'s own machines, but not a name that only ends alike', () => {
    const own = ownLinkDomains(['one.agent.example.net', null]);
    expect(linksToCheck('https://two.agent.example.net/view/1 https://api.github.com/x https://someone.github.io/plan/ https://notgithub.com/x', own)).toEqual(['https://notgithub.com/x']);
  });
});
