/**
 * CMT-2880 — isolated child process for the inherited-hook tests. It mutates
 * intrinsics (Object.prototype.toJSON, Array.prototype.toJSON, an
 * Array.prototype index accessor), so it must NEVER run inside the shared
 * vitest worker: tests/unit/jev-first-stop-check-event-link.test.ts spawns it
 * with vite-node and reads one JSON report from stdout.
 *
 * argv[2] = a fresh temp directory for the provenance log.
 */
import fs from 'node:fs';
import path from 'node:path';
import { JudgmentProvenanceLog, inertContextCopy } from '../../../src/core/JudgmentProvenanceLog.js';

const dir = process.argv[2];
const LINK = '3f1c2a4e-8b7d-4c6e-9a1b-2d3e4f5a6b7c';
const SPOOF = '0e9d8c7b-6a59-4483-b726-150f4e3d2c1b';

function context(stateChars: number): Record<string, unknown> {
  return {
    stage: 'shadow', band: { noMax: 0, yesMin: 0.99 },
    jevYesChoices: ['finished', 'waiting_on_other', 'blocked_error'],
    jevChoice: { label: 'finished', probabilities: { finished: 0.99, waiting_on_other: 0.01, blocked_error: 0, could_continue: 0, unclear: 0 } },
    jevOrders: [
      { order: 'forward', probability: 0.99, choice: null, tokensIn: 100 },
      { order: 'reversed', probability: 0.99, choice: null, tokensIn: 100 },
    ],
    nested: { list: [{ a: 1 }, [2, 3]], stopGateEventId: SPOOF },
    _contentFull: { question: 'why stop?', state: 'x'.repeat(stateChars), stopGateEventId: SPOOF },
  };
}

const calls = { objectToJSON: 0, arrayToJSON: 0, indexGet: 0, indexSet: 0 };
function installToJSONHooks(): () => void {
  Object.defineProperty(Object.prototype, 'toJSON', {
    configurable: true, writable: true, enumerable: false,
    value: function () { calls.objectToJSON++; return 'HOOKED-OBJECT'; },
  });
  Object.defineProperty(Array.prototype, 'toJSON', {
    configurable: true, writable: true, enumerable: false,
    value: function () { calls.arrayToJSON++; return 'HOOKED-ARRAY'; },
  });
  return () => {
    delete (Object.prototype as Record<string, unknown>).toJSON;
    delete (Array.prototype as unknown as Record<string, unknown>).toJSON;
  };
}

function occurrences(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

async function writeOne(label: string, stateChars: number): Promise<Record<string, unknown>> {
  const sub = path.join(dir, label);
  const log = new JudgmentProvenanceLog({ dir: sub });
  const ctx = context(stateChars);
  // Hooks only around the write and flush: module loading has finished.
  const restore = installToJSONHooks();
  let line = '';
  try {
    log.recordDecision({
      component: 'JevFirstDecision', decisionPoint: 'stop-check', context: ctx,
      optionsPresented: ['yes', 'no'], decision: 'no', reason: 'shadow', floor: 'no<=0;yes>=0.99',
      fallbackRung: 'incumbent', arbiter: true, stopGateEventId: LINK,
    });
    await log.flush();
  } finally {
    restore();
  }
  const file = fs.readdirSync(sub).find((f) => f.endsWith('.jsonl'));
  line = file ? fs.readFileSync(path.join(sub, file), 'utf8').trim() : '';
  const parsed = line ? JSON.parse(line) as Record<string, unknown> : {};
  return {
    line,
    hooked: line.includes('HOOKED'),
    linkCount: occurrences(line, LINK),
    spoofCount: occurrences(line, SPOOF),
    truncated: parsed.truncated === true,
    optionsPresented: parsed.optionsPresented,
    privateLink: ((parsed.contextFull as Record<string, unknown> | undefined)?._contentFull as Record<string, unknown> | undefined)?.stopGateEventId ?? null,
    head: typeof (parsed.contextFull as Record<string, unknown> | undefined)?.head === 'string'
      ? (parsed.contextFull as Record<string, string>).head : null,
  };
}

function indexAccessorCheck(): Record<string, unknown> {
  // A hole at index 0, read while Array.prototype carries an index-0 accessor.
  const holey: unknown[] = [];
  holey.length = 3;
  holey[1] = 'b';
  holey[2] = 'c';
  Object.defineProperty(Array.prototype, '0', {
    configurable: true,
    get() { calls.indexGet++; return 'INHERITED'; },
    set() { calls.indexSet++; },
  });
  let result: ReturnType<typeof inertContextCopy>;
  let serialized = '';
  let ownIndex0 = false;
  let proto: unknown = 'unset';
  try {
    result = inertContextCopy({ list: holey });
    if (result.ok) {
      const list = (result.value as Record<string, unknown>).list as unknown[];
      ownIndex0 = Object.prototype.hasOwnProperty.call(list, '0');
      proto = Object.getPrototypeOf(list);
      serialized = JSON.stringify(result.value);
    }
  } finally {
    delete (Array.prototype as unknown as Record<string, unknown>)['0'];
  }
  return { ok: result.ok, serialized, ownIndex0, protoIsNull: proto === null };
}

async function main(): Promise<void> {
  const normal = await writeOne('normal', 100);
  const clamped = await writeOne('clamped', 70_000);
  const index = indexAccessorCheck();
  process.stdout.write(JSON.stringify({ calls, normal, clamped, index }));
}

main().catch((err) => {
  process.stdout.write(JSON.stringify({ error: String((err as Error)?.stack ?? err) }));
  process.exitCode = 1;
});
