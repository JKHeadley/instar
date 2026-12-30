import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { JOURNAL_KINDS } from '../../src/core/CoherenceJournal.js';
import { RECONCILER_ALLOWLIST } from '../../src/core/ReplicatedStoreReconcilerWiring.js';
import { RECOMMENDED_SERVICE_RECORD_KIND, RECOMMENDED_SERVICES_STORE_KEY } from '../../src/recommended/RecommendedServicesReplicatedStore.js';

const root = path.resolve(__dirname, '../..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf-8');

describe('recommended services wiring', () => {
  it('the kind is a real journal kind, and the store is accounted for', () => {
    expect(JOURNAL_KINDS).toContain(RECOMMENDED_SERVICE_RECORD_KIND);
    expect(RECONCILER_ALLOWLIST[RECOMMENDED_SERVICES_STORE_KEY]).toBeTruthy();
  });

  it('the server registers, enables, ingests and passes the ledger', () => {
    const server = read('src/commands/server.ts');
    expect(server).toContain('replicatedKindRegistry.register(RECOMMENDED_SERVICES_KIND_REGISTRATION)');
    const resolver = read('src/core/resolveStateSyncStores.ts');
    expect(resolver).toContain('recommendedServices: { enabled: true }');
    expect(resolver).toContain('!!coherenceJournal && _stateSyncStoresBase?.recommendedServices?.enabled !== false');
    expect(server.slice(server.indexOf('= resolveFinalStateSyncStores({'), server.indexOf('});', server.indexOf('= resolveFinalStateSyncStores({')))).toContain('_stateSyncStoresBase, coherenceJournal, config');
    expect(server).toContain('Rows written while the journal was off');
    expect(server).toContain('ledger.setReplicating(_stateSyncStoresResolved?.recommendedServices?.enabled === true && config.multiMachine?.coherenceJournal?.replication?.enabled === true)');
    expect(server).toContain("kind === 'recommended-service-record'");
    expect(server).toContain('recommendedServicesLedger: _recommendedServicesLedger');
    expect(server).toContain('importLegacyDeclines(_recommendedServicesLedger');
    expect(read('src/server/AgentServer.ts')).toContain('routeCtx.recommendedServicesLedger = options.recommendedServicesLedger');
  });

  it('the old offer paths refuse the retired ids', () => {
    expect(read('src/core/DiscoveryEvaluator.ts')).toContain('isRetiredLegacyOffer(definition.id)');
    expect(read('src/server/routes.ts')).toContain('OFFER_RETIRED');
  });

  it('the server gives the routes a real reach check, a strand check and a key remover', () => {
    const routes = read('src/server/routes.ts');
    expect(routes).toContain('appOfferDestination(ctx.appConversations, ctx.mobilePairingService)');
    expect(routes).toContain("return holdsOfferLease() && (!!ctx.telegram || service === 'telegram' || !!appOffer());");
    expect(routes).toContain("if (service !== 'telegram' && !appOffer()) throw new Error('setup needs a private owner conversation');");
    expect(routes).toContain("if (!holdsOfferLease()) throw new Error('setup needs the serving lease');");
    expect(routes).toContain('rememberAppReply(ctx.config.stateDir, key, eventId, messageId)');
    expect(read('src/server/mobileConversationRoutes.ts')).toContain('noteAppDisplay(svc, deps.pairing, req, marks, results)');
    // Telegram added after install (this recipe) gets its reply script at the restart the key route asks for; an existing script is never replaced.
    const server = read('src/commands/server.ts');
    expect(server).toContain("if (telegramConfig && !fs.existsSync(path.join(config.projectDir, '.claude', 'scripts', 'telegram-reply.sh'))");
    expect(server).toContain('installTelegramRelayForJoinedMachine(config.projectDir, config.stateDir, config.port);');
    expect(routes).toContain("otherRouteWorks: async (service) => (service !== 'telegram' && !!ctx.telegram) || (service !== 'slack' && !!ctx.slack)");
    expect(routes).toContain('deleteSecret: (name) => { new SecretStore({ stateDir: ctx.config.stateDir, forceFileKey: ctx.config.secrets?.forceFileKey }).delete(name); }');
    // The Bitwarden recipe's copy and page list come from the real vault and the real CLI surface, names only.
    expect(routes).toContain('readSecretNames: () => copySourceNames(new SecretStore({ stateDir: ctx.config.stateDir, forceFileKey: ctx.config.secrets?.forceFileKey }).read(), ctx.config as unknown as Record<string, unknown>)');
    expect(routes).toContain("const held = name.startsWith('config.') ? configHeldSecrets(ctx.config as unknown as Record<string, unknown>)[name] : undefined;");
    expect(routes).toContain('bitwarden: realBitwardenSurface(');
    // The GitHub recipe's surface, the agent's name, the config switch a no turns off, and the attention item for a public repository.
    expect(routes).toContain('github: realGitHubBackupSurface(ctx.config.stateDir,');
    // The first list (Offers): the switch, the send to the owner's conversation with its message id, the link base, the taps.
    expect(routes).toContain('offersEnabled: () => ctx.config.recommendedServices?.offers?.enabled ?? isMigrationComplete(ctx.config.stateDir),');
    expect(routes).toContain('ctx.telegram!.sendOfferList(topicId, text, buttons)');
    expect(routes).toContain('registerOfferTapHandler: (handler) => { ctx.telegram?.setRecommendedOfferHandler?.(handler); }');
    expect(routes).toContain('return chooseOffers(ctx.intelligence, rows, texts);');
    expect(routes).toContain('if (app) return app.ownMessages();');
    expect(routes).toContain('reoffersEnabled: () => ctx.config.recommendedServices?.reoffers?.enabled,');
    // Voice transcription: the vault reader every transcription caller falls back to, registered once by the server.
    expect(routes).toContain('registerStoredTranscriptionKey(() => {');
    expect(routes).toContain('.get(VOICE_TRANSCRIPTION_SECRET)');
    // Slack voice notes go through the shared transcriber (paid key incl. the stored one, else on-machine):
    // docs/specs/backup-on-machine-voice.md.
    expect(read('src/commands/server.ts')).toContain("const { transcribeAudioFile } = await import('../core/VoiceTranscription.js');");
    // WhatsApp voice notes go through the shared transcriber too (which reads the stored key).
    expect(read('src/messaging/backends/BaileysBackend.ts')).toContain('await transcribeAudioFile(filepath, { ...this.transcriptionOptions()');
    // A second AI subscription: the real door proofs, and one writer that changes this agent's config and live copy only.
    expect(routes).toContain('signedIn: (door) => proveDoorSignedIn(door),');
    expect(routes).toContain('installed: (door) => detectDoorPath(door) !== null,');
    expect(routes).toContain("writeConfigAtomic(path.join(ctx.config.stateDir, 'config.json'), (cfg) => { cfg.enabledFrameworks = next; return { value: true }; });");
    expect(routes).toContain('ctx.config.enabledFrameworks = typed;');
    // Telegram: the real entry reader, the Bot API probe, the config writer, and the planned restart.
    expect(routes).toContain("configured: () => telegramWrittenHere ?? readTelegramEntry(ctx.config as unknown as { messaging?: unknown }),");
    expect(routes).toContain('probe: (token, chatId) => probeTelegram(token, chatId),');
    expect(routes).toContain("const entry = { type: 'telegram', enabled: true, config: { token, chatId, pollIntervalMs: 2000, stallTimeoutMinutes: 5 } };");
    expect(routes).toContain("requestRestart: async (reason) => (await ctx.requestSupervisedRestart?.(reason, 'recommended-services-telegram')) === true,");
    // Rollout step 5: the existing-agents switch is read live from the config.
    expect(routes).toContain('existingAgentsEnabled: () => !!ctx.config.recommendedServices?.offers?.existingAgents,');
    // Cloudflare: the real API client, this agent's tunnel block (remembered until the restart), one public read, the planned restart.
    expect(routes).toContain('api: realCloudflareApi(),');
    expect(routes).toContain('tunnelConfigured: () => (tunnelWrittenHere ? tunnelWrittenHere.value : tunnelFromConfig()),');
    expect(routes).toContain('cfg.tunnel = namedTunnelBlock(cfg.tunnel as Record<string, unknown> | undefined, { token, hostname });');
    expect(routes).toContain('cfg.tunnel = restoredTunnelBlock(cfg.tunnel as Record<string, unknown> | undefined, previous);');
    expect(routes).toContain('const tunnelFromConfig = (): TunnelSettings | null => tunnelSettingsFrom(ctx.config.tunnel);');
    expect(routes).toContain('const r = await fetch(`https://${hostname}/health`, { signal: AbortSignal.timeout(8000), redirect: \'manual\' });');
    expect(routes).toContain("requestRestart: async (reason) => (await ctx.requestSupervisedRestart?.(reason, 'recommended-services-cloudflare')) === true,");
    // The key route refuses a Cloudflare value the sync could not use, before anything is stored.
    expect(read('src/server/recommendedServiceRoutes.ts')).toContain("if (row.id === 'cloudflare-domain' && !parseCloudflareSecret(value)) {");
    const adapter = fs.readFileSync(path.join(root, 'src/messaging/TelegramAdapter.ts'), 'utf8');
    expect(adapter).toContain("if (query.data.startsWith('rs:'))");
    expect(adapter).toContain('this.recommendedOfferHandler({ action: m[1] === \'y\' ? \'yes\' : \'no\', nonce: m[2]!, fromIsOwner })');
    expect(routes).toContain("disableGitBackup: () => { writeConfigAtomic(path.join(ctx.config.stateDir, 'config.json'), (cfg) => { cfg.gitBackup = { ...((cfg.gitBackup as Record<string, unknown>) ?? {}), enabled: false }; return { value: true }; }); },");
    expect(routes).toContain('raiseAttention: async (id, title, text) => {');
  });

  it('a lone machine backs its choices up', () => {
    expect(read('src/core/BackupManager.ts')).toContain("'state/recommended-services/'");
  });
});
