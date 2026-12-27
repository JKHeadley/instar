/**
 * For tests about what happens after a learned skill was changed: another session reads every waiting change at once and
 * agrees. The waiting itself is tested in tests/unit/skill-learning-reading.test.ts.
 */
import type { CommitProtocol } from '../../src/monitoring/skillLearning/CommitProtocol.js';
import type { VersionStore } from '../../src/monitoring/skillLearning/VersionStore.js';
import type { CommitResult } from '../../src/monitoring/skillLearning/types.js';

export function readAtOnce(protocol: CommitProtocol, versions: VersionStore): CommitProtocol {
  const read = async (name: string, act: () => Promise<CommitResult>, onlyProposes = false): Promise<CommitResult> => {
    const first = await act();
    if (first.ok || first.reason !== 'awaiting-reading') return first;
    for (const p of versions.openProposals(name)) if (!p.reading) versions.recordReading(name, p.id, 'pass', { reader: 'another-session' });
    return onlyProposes ? first : act(); // a proposed create or patch is made at the end of the pass
  };
  const write = protocol.write.bind(protocol); const move = protocol.move.bind(protocol);
  protocol.write = (op, name, raw, ctx) => read(name, () => write(op, name, raw, ctx), !!ctx.reading && (op === 'create' || op === 'patch'));
  protocol.move = (op, name, from, to, ctx) => read(name, () => move(op, name, from, to, ctx));
  return protocol;
}
