import { describe, expect, it } from 'vitest';
import { parseDiagnosisGroupMembers } from '../../../src/localVerify/diagnosisSeams.js';

describe('diagnosis process-group scan', () => {
  it('excludes its own ps probe while retaining real descendants', () => {
    const rows = '100 1 100 Ss node\n101 100 100 R ps\n102 100 100 S npm\n103 102 100 S node\n104 1 104 Ss node\n';
    expect(parseDiagnosisGroupMembers(rows, 100)).toEqual([102, 103]);
    expect(parseDiagnosisGroupMembers('100 1 100 Ss node\n101 100 100 R ps\n', 100)).toEqual([]);
    expect(parseDiagnosisGroupMembers('100 1 100 Ss node\n101 100 100 R (ps)\n', 100)).toEqual([]);
    expect(parseDiagnosisGroupMembers('100 1 100 Ss node\n101 1 100 R (ps)\n102 100 100 S (node)\n', 100)).toEqual([101, 102]);
  });

  it('does not count a process that is already ending as a surviving worker', () => {
    // As macOS listed it under load, 26 times in 1,400 looks: a child of the leader, state ?NE, gone a moment later.
    expect(parseDiagnosisGroupMembers('100 1 100 Ss node\n101 100 100 RN ps\n102 100 100 ?NE (node)\n', 100)).toEqual([]);
    expect(parseDiagnosisGroupMembers('100 1 100 Ss node\n101 100 100 R ps\n102 100 100 Z node <defunct>\n', 100)).toEqual([]);
    expect(parseDiagnosisGroupMembers('100 1 100 Ss node\n101 100 100 RN ps\n102 100 100 ?NE (node)\n103 100 100 SN node\n', 100)).toEqual([103]);
  });

  it('refuses a non-leader or missing leader rather than claiming cleanup', () => {
    expect(parseDiagnosisGroupMembers('100 1 99 S node\n101 100 99 R ps\n', 100)).toBeNull();
    expect(parseDiagnosisGroupMembers('', 100)).toBeNull();
  });
});
