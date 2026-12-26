/**
 * A hook in hooks/custom may have the name of one in hooks/instar. With one id for both, the saved map held
 * one and the check compared the other with it: the same change at every check, though nobody had edited a file.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CapabilityMapper } from '../../src/core/CapabilityMapper.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let root: string;
const file = (...parts: string[]) => path.join(root, '.instar', ...parts);
const hook = (folder: string, name: string, text: string) => {
  fs.mkdirSync(file('hooks', folder), { recursive: true });
  fs.writeFileSync(file('hooks', folder, name), `#!/bin/bash\necho ${text}\n`);
};
const mapper = () => new CapabilityMapper({ projectDir: root, stateDir: file(), projectName: 'example', version: '1.0.0', port: 4040 });
const hooks = async () => (await mapper().refresh()).domains.flatMap((d) => d.capabilities).filter((c) => c.type === 'hook');
const drift = async (m = mapper()) => {
  const r = await m.detectDrift();
  return { added: r.added.map((c) => c.id), removed: r.removed.map((c) => c.id), changed: r.changed.map((c) => `${c.id} ${c.field}`) };
};
const NOTHING = { added: [], removed: [], changed: [] };

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'same-hook-'));
  hook('instar', 'greet.sh', 'built-in');
  hook('custom', 'greet.sh', 'own');
});
afterEach(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/capability-mapper-same-hook-name.test.ts' }));

describe('two hooks of one name', () => {
  it('nothing edited: the check reports nothing, and each hook has its own id', async () => {
    const found = await hooks();
    expect(await drift()).toEqual(NOTHING);
    expect(found.map((c) => [c.id, c.name, c.provenance, c.files?.[0]]).sort()).toEqual([
      ['hook:custom/greet.sh', 'greet.sh', 'agent', '.instar/hooks/custom/greet.sh'],
      ['hook:greet.sh', 'greet.sh', 'instar', '.instar/hooks/instar/greet.sh'],
    ]);
  });

  it('the order in which the two are read does not matter', async () => {
    const turned = () => {
      const m = mapper() as unknown as { scan: () => Promise<unknown[]> };
      const scan = m.scan.bind(m);
      m.scan = async () => (await scan()).reverse();
      return m as unknown as CapabilityMapper;
    };
    await mapper().refresh();
    expect(await drift(turned())).toEqual(NOTHING);
    await turned().refresh();
    expect(await drift()).toEqual(NOTHING);
  });

  it('a real edit names the hook that was edited, and only that one', async () => {
    await mapper().refresh();
    hook('custom', 'greet.sh', 'own, edited');
    expect(await drift()).toEqual({ ...NOTHING, changed: ['hook:custom/greet.sh contentHash'] });
    await mapper().refresh();
    hook('instar', 'greet.sh', 'built-in, updated');
    expect(await drift()).toEqual({ ...NOTHING, changed: ['hook:greet.sh contentHash'] });
  });

  it('the custom one is removed: that is reported, and the built-in one is unchanged', async () => {
    await mapper().refresh();
    SafeFsExecutor.safeRmSync(file('hooks', 'custom', 'greet.sh'), { operation: 'tests/unit/capability-mapper-same-hook-name.test.ts' });
    expect(await drift()).toEqual({ ...NOTHING, removed: ['hook:custom/greet.sh'] });
  });
});

describe('what stays', () => {
  it('a hook whose name is there once keeps its id, in either folder', async () => {
    hook('instar', 'one.sh', 'one');
    hook('custom', 'two.sh', 'two');
    const ids = (await hooks()).map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(['hook:one.sh', 'hook:two.sh', 'hook:greet.sh']));
  });

  it('a finished proposal that names the hook still belongs to the custom one', async () => {
    fs.mkdirSync(file('state', 'evolution'), { recursive: true });
    fs.writeFileSync(file('state', 'evolution', 'evolution-queue.json'), JSON.stringify({ proposals: [{ id: 'EVO-1', status: 'implemented', tags: ['capability:hook:greet.sh'] }] }));
    const custom = (await hooks()).find((c) => c.files?.[0].includes('/custom/'));
    expect([custom?.provenance, custom?.evolutionProposal]).toEqual(['agent', 'EVO-1']);
  });
});
