import { describe, expect, it } from 'vitest';
import { addAgentSpeedDeadlines, AGENT_SPEED_DEADLINES_SECTION } from '../../src/scaffold/agentSpeedDeadlines.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';

describe('agent-speed deadline guidance', () => {
  it('renders the same section once in the Claude template and a legacy file', () => {
    const fresh = generateClaudeMd('test', 'agent', 4042, false);
    expect(fresh.split(AGENT_SPEED_DEADLINES_SECTION)).toHaveLength(2);
    const legacy = '# AGENTS.md\n\nOperator text.  \n';
    const upgraded = addAgentSpeedDeadlines(legacy);
    expect(upgraded).toBe(legacy + '\n' + AGENT_SPEED_DEADLINES_SECTION + '\n');
    expect(addAgentSpeedDeadlines(upgraded)).toBe(upgraded);
  });

  it('preserves an existing section and ignores a heading inside an example', () => {
    const custom = '## Agent-speed deadlines\n\nOperator wording.\n';
    expect(addAgentSpeedDeadlines(custom)).toBe(custom);
    const inlineExample = 'The marker is `<!--`.\n\n' + custom;
    expect(addAgentSpeedDeadlines(inlineExample)).toBe(inlineExample);
    const example = '# Example\n\n```md\n## Agent-speed deadlines\n```\n';
    expect(addAgentSpeedDeadlines(example)).toContain(AGENT_SPEED_DEADLINES_SECTION);
    const comment = '<!--\n## Agent-speed deadlines\n-->\n';
    expect(addAgentSpeedDeadlines(comment)).toContain(AGENT_SPEED_DEADLINES_SECTION);
  });
  it('places the guidance outside an unfinished code example and stays idempotent', () => {
    const legacy = '# Example\n\n```md\n## Agent-speed deadlines\n';
    const updated = addAgentSpeedDeadlines(legacy);
    expect(updated).toBe(AGENT_SPEED_DEADLINES_SECTION + '\n\n' + legacy);
    expect(addAgentSpeedDeadlines(legacy, { appendOnly: true })).toBe(legacy);
    expect(addAgentSpeedDeadlines(updated)).toBe(updated);
  });
  it('preserves leading front matter and a banner when EOF is inside a comment', () => {
    const header = '---\ntitle: Local notes\n---\n\n<!-- Generated -->\n\n';
    const malformed = '    example\n\n<!-- Incomplete comment\n';
    const updated = addAgentSpeedDeadlines(header + malformed);
    expect(updated).toBe(header + AGENT_SPEED_DEADLINES_SECTION + '\n\n' + malformed);
    expect(addAgentSpeedDeadlines(updated)).toBe(updated);
    expect(addAgentSpeedDeadlines('')).toBe(AGENT_SPEED_DEADLINES_SECTION + '\n');
  });
  it('ignores an apparent heading inside YAML front matter', () => {
    const legacy = '---\n## Agent-speed deadlines\n---\n\n# Agent\n';
    const updated = addAgentSpeedDeadlines(legacy);
    expect(updated).toBe(legacy + '\n' + AGENT_SPEED_DEADLINES_SECTION + '\n');
    expect(addAgentSpeedDeadlines(updated)).toBe(updated);
  });
});
