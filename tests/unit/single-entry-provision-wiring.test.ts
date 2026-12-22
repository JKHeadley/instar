/**
 * Wiring integrity for single-entry provision (docs/specs/single-entry-provision.md).
 *
 * The module, route and e2e tests all build the provisioner themselves, so a server.ts that never
 * constructs it, or never hands it to the AgentServer, would pass every one of them and leave the
 * route answering 503 forever. SOURCE assertions (the repo's pattern for server.ts wiring): the boot
 * path builds the real provisioner with a fresh-from-disk allow read and the machine-local journal,
 * passes it into the AgentServer options, and the AgentServer puts it into the route context. The
 * push setting still gates full transfers. A manual fill can add missing entries.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(__dirname, '..', '..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf-8');

describe('single-entry provision wiring — SOURCE', () => {
  const server = read('src/commands/server.ts');
  const agentServer = read('src/server/AgentServer.ts');
  const routes = read('src/server/routes.ts');

  it('server.ts builds the real provisioner with a fresh allow read, the registry and the signed client', () => {
    const at = server.indexOf('_singleEntryProvision = new sepMod.SingleEntryProvision({');
    expect(at).toBeGreaterThan(0);
    const block = server.slice(at, server.indexOf('} catch (err)', at));
    expect(block).toContain('allowSetting: () => sepMod.readProvisionAllowFile(config.stateDir)');
    expect(block).not.toContain('liveConfig');
    expect(block).toContain('meshIdMgr.getActiveMachines()');
    expect(block).toContain('meshIdMgr.getEncryptionPublicKeyPem(machineId)');
    expect(block).toContain('sepClient.send(');
    expect(block).toContain('journal: new sepMod.ProvisionJournal(config.stateDir)');
    expect(block).toContain('lc.holdsLease()');
    // The sender never touches the bulk switches.
    expect(block).not.toContain('pushEnabled');
    expect(block).not.toContain('provisionAll');
    // Its own signed client refuses redirects.
    const clientAt = server.lastIndexOf('const sepClient = new clientMod.MeshRpcClient({', at);
    expect(clientAt).toBeGreaterThan(0);
    expect(server.slice(clientAt, at)).toContain("redirect: 'error'");
  });

  it('server.ts passes the provisioner into the AgentServer AFTER building it', () => {
    const built = server.indexOf('_singleEntryProvision = new sepMod.SingleEntryProvision({');
    const passed = server.indexOf('singleEntryProvision: _singleEntryProvision ?? undefined');
    expect(passed).toBeGreaterThan(0);
    expect(built).toBeLessThan(passed);
    // It rides in the same AgentServer options object as the secret-sync handle.
    const line = server.slice(server.lastIndexOf('\n', passed), server.indexOf('\n', passed));
    expect(line).toContain('secretSync: _secretSyncHandle ?? undefined');
    const ctor = server.lastIndexOf('const server = new AgentServer({', passed);
    expect(ctor).toBeGreaterThan(built);
    expect(server.slice(ctor + 'const server = new AgentServer({'.length, passed)).not.toContain('new AgentServer(');
  });

  it('the AgentServer hands it to the route context, and the route reads it', () => {
    expect(agentServer).toContain("singleEntryProvision?: import('../core/SingleEntryProvision.js').SingleEntryProvision;");
    expect(agentServer).toContain('singleEntryProvision: options.singleEntryProvision ?? null,');
    expect(routes).toContain("router.post('/secrets/provision-entry'");
    expect(routes).toContain('const sep = ctx.singleEntryProvision;');
  });

  it('requires pushEnabled for a full push while allowing a manual fill of missing entries', () => {
    expect(server).toContain('const _secretSyncPushEnabled = _secretSyncEnabled && (_secretSyncCfg?.pushEnabled ?? false);');
    expect(server).toContain('provisionAll: (missingOnly = false) => _secretSyncPushEnabled || missingOnly');
    expect(routes).toContain("error: 'push disabled (receive-only). Set multiMachine.secretSync.pushEnabled=true on the machine whose secret store is authoritative.'");
  });
});
