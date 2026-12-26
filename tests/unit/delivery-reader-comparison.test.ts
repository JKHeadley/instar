/** Do two installed builds treat the inbound delivery records the same way? */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { deliveryPartOf, deliveryReadersDiffer } from '../../src/core/deliveryReaderComparison.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/** Makes a file large enough to be compared by its parts. */
const PAD = Array.from({ length: 1200 }, (_, i) => `// padding line ${i} that says nothing about any record`).join('\n');

const sessionManager = (o: { tick?: string; keyCheck?: string; drain?: string } = {}): string => `${PAD}
export class SessionManager {
    tick() {
        return ${o.tick ?? '1'};
    }
    drain() {
${Array.from({ length: 200 }, (_, i) => `        this.step(${i});`).join('\n')}
        ${o.drain ?? 'this.settle();'}
${Array.from({ length: 200 }, (_, i) => `        this.step(${i});`).join('\n')}
        return this.inboundDeliveries.next();
    }
    async performStuckInputKeyEffect(name, 
    /** Called before a delayed key. */
    before) {
        ${o.keyCheck ?? 'before();'}
        await this.press(name);
    }
}
`;

const server = (o: { boot?: string; far?: string; when?: string; purgeLast?: boolean } = {}): string => `${PAD}
export async function startServer(options) {
    if (${o.when ?? 'options.foreground'}) {
        ${o.far ?? 'openDoor();'}
${o.purgeLast ? '' : '        await manager.purgeDeadSessions();\n'}${Array.from({ length: 200 }, (_, i) => `        step(${i});`).join('\n')}
        void manager.recoverPendingInjects().catch((err) => {
            ${o.boot ?? 'report(err);'}
        });
${o.purgeLast ? '        await manager.purgeDeadSessions();\n' : ''}    }
}
`;

const BUILD: Record<string, string> = {
  'core/InboundDeliveryStore.js': 'export class InboundDeliveryStore {\n    open() { return 1; }\n}\n',
  'core/SessionManager.js': sessionManager(),
  'commands/server.js': server(),
  'messaging/earlierSessionCloseout.js': 'export function closeQueuedAtSwitchOff(ledger) {\n    return ledger.transition(1);\n}\n',
  'core/preparedDeliveryOrder.js': 'export const earlier = (a, b) => a.ordinal < b.ordinal;\n',
  'core/Unrelated.js': 'export const a = 1;\n',
};

let dir: string;
beforeEach(() => { dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'delivery-readers-'))); });
afterEach(() => {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/delivery-reader-comparison.test.ts' });
});

function writeBuild(dist: string, files: Record<string, string>): string {
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dist, name)), { recursive: true });
    fs.writeFileSync(path.join(dist, name), text);
  }
  return dist;
}

describe('deliveryReadersDiffer', () => {
  const differ = (older: Record<string, string>, running: Record<string, string> = BUILD): Promise<string | null> =>
    deliveryReadersDiffer(writeBuild(path.join(dir, 'running'), running), writeBuild(path.join(dir, 'older'), older));

  it('two builds with the same delivery code count as the same, whatever else changed', async () => {
    expect(await differ({
      ...BUILD,
      'core/Unrelated.js': 'export const a = 2;\n',
      'core/SessionManager.js': sessionManager({ tick: '2' }),
      'commands/server.js': server({ far: 'openWindow();' }),
    })).toBeNull();
  });

  it.each([
    ['the store itself', { 'core/InboundDeliveryStore.js': 'export class InboundDeliveryStore {\n    open() { return 2; }\n}\n' }, 'core/InboundDeliveryStore.js'],
    ['a method far away from where it names the records', { 'core/SessionManager.js': sessionManager({ drain: 'this.settleTwice();' }) }, 'core/SessionManager.js'],
    ['only the check before a delayed key', { 'core/SessionManager.js': sessionManager({ keyCheck: '' }) }, 'core/SessionManager.js'],
    ['the block around a mention in a very long function', { 'commands/server.js': server({ boot: 'ignore(err);' }) }, 'commands/server.js'],
    ['only the condition a recovery stands under', { 'commands/server.js': server({ when: 'options.background' }) }, 'commands/server.js'],
    ['only the order of clearing and recovery', { 'commands/server.js': server({ purgeLast: true }) }, 'commands/server.js'],
    ['the helper that closes queued rows', { 'messaging/earlierSessionCloseout.js': 'export function closeQueuedAtSwitchOff(ledger) {\n    return ledger.transition(2);\n}\n' }, 'messaging/earlierSessionCloseout.js'],
    ['the helper that orders prepared rows', { 'core/preparedDeliveryOrder.js': 'export const earlier = (a, b) => a.ordinal <= b.ordinal;\n' }, 'core/preparedDeliveryOrder.js'],
  ])('refuses and names the file when %s differs', async (_what, change, file) => {
    expect(await differ({ ...BUILD, ...change })).toBe(`${file} handles delivery records differently in the older build`);
  });

  it('finds a new file that names the records, on either side, without a list', async () => {
    const extra = { ...BUILD, 'core/NewReader.js': "open('inbound-delivery.sqlite');\n" };
    expect(await differ(BUILD, extra)).toBe('core/NewReader.js handles delivery records only in the running build');
    SafeFsExecutor.safeRmSync(path.join(dir, 'running'), { recursive: true, operation: 'tests/unit/delivery-reader-comparison.test.ts' });
    expect(await differ(extra, BUILD)).toBe('core/NewReader.js handles delivery records only in the older build');
  });

  it('refuses a build that is missing, unreadable, or names the records nowhere', async () => {
    const running = writeBuild(path.join(dir, 'running'), BUILD);
    expect(await deliveryReadersDiffer(running, path.join(dir, 'absent'))).toContain('could not be compared');
    const broken = writeBuild(path.join(dir, 'broken'), BUILD);
    fs.symlinkSync(path.join(dir, 'gone.js'), path.join(broken, 'core', 'Dangling.js'));
    expect(await deliveryReadersDiffer(running, broken)).toContain('could not be compared');
    const empty = writeBuild(path.join(dir, 'empty'), { 'a.js': 'export const a = 1;\n' });
    expect(await deliveryReadersDiffer(empty, empty)).toContain('no delivery code was found');
  });

  it('takes the whole file when a mention has no complete block around it', () => {
    const mention = (text: string): string => `${PAD}\nconst page = \`\n${text}\n            \${store.inboundDeliveries}\n  }\`;\n`;
    expect(deliveryPartOf('core/Page.js', mention('  if (a) {'))).toBe(mention('  if (a) {'));
  });

  it('keeps the condition before an else', () => {
    const page = (first: string): string => `${PAD}\nexport function f(a) {\n    if (${first}) {\n        x();\n    }\n    else {\n${'        y();\n'.repeat(130)}        a.inboundDeliveries.next();\n    }\n}\n`;
    expect(deliveryPartOf('core/F.js', page('a.b'))).not.toBe(deliveryPartOf('core/F.js', page('a.c')));
    expect(deliveryPartOf('core/F.js', page('a.b'))!.length).toBeLessThan(1_000);
  });

  it('ignores a large file that names the records in comments only', () => {
    expect(deliveryPartOf('core/Talk.js', `${PAD}\n/**\n * see PendingInjectStore\n */\nexport const a = 1;\n`)).toBeNull();
  });
});

describe('on real compiler output', () => {
  it('finds the delivery methods of the session manager and leaves the rest out', { timeout: 60_000 }, () => {
    const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'core', 'SessionManager.ts'), 'utf8');
    const built = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
    const part = deliveryPartOf('core/SessionManager.js', built)!;
    expect(part.length).toBeGreaterThan(10_000);
    expect(part.length).toBeLessThan(built.length / 2); // not taken whole: every mention had its complete block
    const changed = (from: string | RegExp, to: string): string => {
      const text = built.replace(from, to);
      expect(text).not.toBe(built);
      return deliveryPartOf('core/SessionManager.js', text)!;
    };
    expect(changed(/\n( {4}(?:async )?performStuckInputKeyEffect\([^\n]*\{)\n/, '\n$1\n        void 0;\n')).not.toBe(part);
    expect(changed(/\n( {4}stopMonitoring\(\) \{)\n/, '\n$1\n        void 0;\n')).toBe(part);
    // The regular look at all sessions changes often; only its pass over the deliveries counts.
    expect(changed(/\n( {4}async #monitorTick\(\) \{)\n/, '\n$1\n        void 0;\n')).toBe(part);
    expect(changed('this.codexDeliveryObserver.sweep()', 'this.codexDeliveryObserver.sweep(1)')).not.toBe(part);
    // The comparison no longer sees where that pass is called, so its place is fixed here for every build: once, last in the look.
    expect(built.split('this.#observeDeliveries()').length).toBe(2);
    expect(built).toMatch(/\n {12}this\.#observeDeliveries\(\);\n {8}\}\n {8}finally \{\n {12}this\.monitoringInProgress = false;\n/);
  });
});
