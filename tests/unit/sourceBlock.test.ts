import { describe, it, expect } from 'vitest';
import { blockFrom, restOfBlock } from '../helpers/sourceBlock.js';

const SRC = [
  'function a() {',
  "  const s = '}{';",
  '  // a } in a comment',
  '  /* and { here */',
  '  const t = `x ${1} }`;',
  '  if (x) {',
  '    y();',
  '  }',
  '  z();',
  '}',
  'function b() { other(); }',
].join('\n');

describe('blockFrom', () => {
  it('stops at the brace that closes the first block, however long it is', () => {
    const body = blockFrom(SRC, 'function a()');
    expect(body.endsWith('  z();\n}')).toBe(true);
    expect(body).not.toContain('function b');
    expect(blockFrom(SRC, 'if (x)')).toBe('if (x) {\n    y();\n  }');
  });
  it('keeps text far past any fixed window when the block is long', () => {
    const long = `run({\n${'  pad: 1,\n'.repeat(400)}  plannedRestart: true,\n});\nafter();`;
    const b = blockFrom(long, 'run(');
    expect(b).toContain('plannedRestart: true');
    expect(b).not.toContain('after()');
  });
  it('throws when the marker is missing, so a renamed marker fails loudly', () => {
    expect(() => blockFrom(SRC, 'function c()')).toThrow('marker not found');
  });
});

describe('restOfBlock', () => {
  it('reads past inner blocks to the end of the enclosing one', () => {
    const rest = restOfBlock(SRC, "const s = ");
    expect(rest).toContain('y();');
    expect(rest).toContain('z();');
    expect(rest).not.toContain('function b');
  });
});
