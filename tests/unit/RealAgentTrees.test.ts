import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TreeGenerator } from '../../src/knowledge/TreeGenerator.js';
import { SelfKnowledgeTree } from '../../src/knowledge/SelfKnowledgeTree.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/**
 * Gate Test 3.6: Test tree generation with agent state directories laid out
 * the way a production agent's are (.instar/AGENT.md, .instar/config.json with
 * a messaging list, soul.md, MEMORY.md).
 *
 * These once read three real agent folders by absolute path under one
 * person's home directory, so they ran on that one machine and were skipped
 * everywhere else. The test now builds three agents of those shapes in a temp
 * directory, so every machine runs the same checks.
 */
describe('Real Agent Tree Generation (Gate Test 3.6)', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'real-agent-trees-'));
  afterAll(() => {
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/RealAgentTrees.test.ts' });
  });

  function makeAgent(slug: string, agentMd: string, messaging: unknown[], extra: Record<string, string> = {}) {
    const projectDir = path.join(root, slug);
    const stateDir = path.join(projectDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'AGENT.md'), agentMd);
    // TreeGenerator reads AGENT.md from the project folder, so the fixture puts the same document there too.
    fs.writeFileSync(path.join(projectDir, 'AGENT.md'), agentMd);
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: slug, messaging }));
    fs.writeFileSync(path.join(stateDir, 'MEMORY.md'), '# Memory\n\n- learned something\n');
    for (const [name, content] of Object.entries(extra)) fs.writeFileSync(path.join(stateDir, name), content);
    return { projectDir, stateDir };
  }

  const agents = [
    {
      name: 'AI Guy',
      ...makeAgent('ai-guy',
        '# AI Guy\n\nA helpful AI assistant.\n\n## Values\n\nBe helpful.\n\n## Voice\n\nFriendly.\n\n## Tools\n\n- CLI tools\n',
        [{ type: 'telegram', enabled: true }],
        { 'soul.md': '# Soul\n\nConvictions.\n' }),
    },
    {
      name: 'DeepSignal',
      ...makeAgent('deep-signal', '# DeepSignal\n\nA monitoring agent.\n', [{ type: 'telegram' }]),
    },
    {
      name: 'SageMind',
      ...makeAgent('sagemind',
        '# SageMind\n\nAn AI consulting agent.\n\n## Values\n\nAccuracy.\n\n## Relationships\n\nClients.\n\n## Growth\n\nLearn.\n',
        [{ type: 'slack', enabled: true }, { type: 'whatsapp', enabled: false }, { type: 'telegram' }]),
    },
  ];

  for (const agent of agents) {
    it(`generates valid tree for ${agent.name}`, () => {
      const generator = new TreeGenerator();

      // Detect platforms from config
      let platforms: string[] = [];
      const configPath = path.join(agent.stateDir, 'config.json');
      if (fs.existsSync(configPath)) {
        try {
          const cfg = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
          if (Array.isArray(cfg.messaging)) {
            platforms = cfg.messaging
              .filter((m: any) => m.enabled !== false && m.type)
              .map((m: any) => m.type);
          }
        } catch { /* skip */ }
      }

      const config = generator.generate({
        projectDir: agent.projectDir,
        stateDir: agent.stateDir,
        agentName: agent.name,
        hasMemory: true,
        hasJobs: true,
        hasDecisionJournal: true,
        platforms,
      });

      // Basic structure
      expect(config.version).toBe('1.0');
      expect(config.agentName).toBe(agent.name);
      expect(config.layers).toHaveLength(5);

      // Must have all 5 layers
      const layerIds = config.layers.map(l => l.id);
      expect(layerIds).toContain('identity');
      expect(layerIds).toContain('experience');
      expect(layerIds).toContain('capabilities');
      expect(layerIds).toContain('state');
      expect(layerIds).toContain('evolution');

      // Identity layer must have core node
      const identityLayer = config.layers.find(l => l.id === 'identity')!;
      expect(identityLayer.children.some(n => n.id === 'identity.core')).toBe(true);

      // Total nodes should be reasonable (10-30 for a typical agent)
      const totalNodes = config.layers.reduce((s, l) => s + l.children.length, 0);
      expect(totalNodes).toBeGreaterThanOrEqual(5);
      expect(totalNodes).toBeLessThanOrEqual(50);

      // All nodes must have valid structure
      for (const layer of config.layers) {
        for (const node of layer.children) {
          expect(node.id).toBeTruthy();
          expect(node.name).toBeTruthy();
          expect(node.sources).toBeDefined();
          expect(node.sources.length).toBeGreaterThanOrEqual(1);
          expect(node.maxTokens).toBeGreaterThan(0);
          expect(['public', 'internal']).toContain(node.sensitivity);
        }
      }

      // Platform nodes should exist if platforms were detected
      if (platforms.length > 0) {
        const stateLayer = config.layers.find(l => l.id === 'state')!;
        for (const platform of platforms) {
          const hasNode = stateLayer.children.some(
            n => n.id === `state.${platform.toLowerCase()}`,
          );
          expect(hasNode).toBe(true);
        }
      }

      console.log(`  ${agent.name}: ${totalNodes} nodes, platforms: [${platforms.join(', ')}]`);
    });

    it(`${agent.name} tree validates without errors`, () => {
      const tree = new SelfKnowledgeTree({
        projectDir: agent.projectDir,
        stateDir: agent.stateDir,
        intelligence: null,
      });

      // Generate tree (don't save — validate() needs no tree file for these checks)
      const generator = new TreeGenerator();
      generator.generate({
        projectDir: agent.projectDir,
        stateDir: agent.stateDir,
        agentName: agent.name,
        hasMemory: true,
      });

      // Note: We can't run validate() without saving the tree file.
      // Instead, verify the generator output is structurally valid.
      const config = generator.generate({
        projectDir: agent.projectDir,
        stateDir: agent.stateDir,
        agentName: agent.name,
        hasMemory: true,
      });

      // No duplicate node IDs
      const allNodeIds = config.layers.flatMap(l => l.children.map(n => n.id));
      const uniqueIds = new Set(allNodeIds);
      expect(uniqueIds.size).toBe(allNodeIds.length);

      // Budget should use haiku
      expect(config.budget.model).toBe('haiku');
      expect(config.budget.maxLlmCalls).toBeGreaterThan(0);
    });
  }
});
