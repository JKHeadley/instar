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
  it.each(['\n', '\r\n'])('an existing agent gets the two newer sentences, and its own text stays (line end %j)', (lineEnd) => {
    const newer = ['- When you give a person a date,', '- Report problems outside your role'];
    const first = AGENT_SPEED_DEADLINES_SECTION.split('\n').filter(line => !newer.some(start => line.startsWith(start))).join('\n');
    const file = (section: string) => `# Agent\n\n${section}\n\n## My notes\n\nOwn words.\n`.replaceAll('\n', lineEnd);
    expect(first).not.toBe(AGENT_SPEED_DEADLINES_SECTION);
    const updated = addAgentSpeedDeadlines(file(first), { appendOnly: true });
    expect(updated).toBe(file(AGENT_SPEED_DEADLINES_SECTION));
    expect(addAgentSpeedDeadlines(updated)).toBe(updated);
    expect(addAgentSpeedDeadlines(first)).toBe(AGENT_SPEED_DEADLINES_SECTION);
    const edited = file(first.replace('Name any real wait', 'Always name a wait'));
    expect(addAgentSpeedDeadlines(edited)).toBe(edited);
    const lastPoint = AGENT_SPEED_DEADLINES_SECTION.slice(AGENT_SPEED_DEADLINES_SECTION.lastIndexOf('\n- '));
    for (const own of ['', '\n- Tell me about problems first.']) {
      const changedLater = file(AGENT_SPEED_DEADLINES_SECTION.replace(lastPoint, own));
      expect(addAgentSpeedDeadlines(changedLater)).toBe(changedLater);
    }
  });
});
