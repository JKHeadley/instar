import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import pc from 'picocolors';
import { telegramFetch } from '../../messaging/telegram-egress.js';
import { isTelegramSkip, TELEGRAM_APP_ONLY_NOTE, TELEGRAM_BOT_LIMIT_HINT } from './telegram-bot-limit.js';
import type { WizardAnswers } from './state-machine.js';

export async function askUser(promptText: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(promptText, (answer) => {
      rl.close();
      resolve(answer || '');
    });
  });
}

/** Native Telegram setup for both wizard drivers. */
export async function runTelegramSetup(options: { projectDir: string }): Promise<Partial<WizardAnswers>> {
  console.log();
  console.log(pc.bold('  Telegram setup'));
  console.log(pc.dim('  This takes about 2 minutes. I\'ll walk you through each step.'));
  console.log();
  console.log(pc.bold('  Step 1 of 3 — Create a bot'));
  console.log('  • Open https://web.telegram.org/a/ in your browser');
  console.log('  • Search for @BotFather and start a chat');
  console.log('  • Send /newbot and follow the prompts:');
  console.log('      – Display name (e.g. "Instar Codey")');
  console.log('      – Username (must end with "bot", e.g. "instar_codey_bot")');
  console.log('  • BotFather will reply with a token like 1234567890:AAH...');
  console.log(pc.dim(`  ${TELEGRAM_BOT_LIMIT_HINT}`));
  console.log();

  let token = '';
  let botUsername = '';
  for (let attempt = 0; attempt < 5; attempt++) {
    const input = (await askUser('  Paste the bot token here: ')).trim();
    if (isTelegramSkip(input)) {
      console.log(pc.yellow(`  ${TELEGRAM_APP_ONLY_NOTE}`));
      return { telegramConfigured: false };
    }
    if (!input) {
      console.log(pc.yellow('  That looked blank — paste the token from BotFather (the long string).'));
      continue;
    }
    console.log(pc.dim('  Verifying token with Telegram…'));
    const verified = await telegramGetMe(input);
    if (!verified.ok) {
      console.log(pc.yellow(`  Telegram rejected that token: ${verified.error}. Try pasting it again.`));
      continue;
    }
    token = input;
    botUsername = verified.username;
    console.log(pc.green(`  ✓ Bot verified: @${botUsername}`));
    break;
  }
  if (!token) {
    console.log(pc.yellow('  Skipping Telegram for now. You can finish setup by chatting your agent later.'));
    return { telegramConfigured: false };
  }

  console.log();
  console.log(pc.bold('  Step 2 of 3 — Connect a chat'));
  console.log(`  • In Telegram, create a new group (or open an existing one)`);
  console.log(`  • Add @${botUsername} as a member`);
  console.log('  • Send any message in the group ("hi" works)');
  console.log();
  await askUser('  Press Enter once you\'ve done that > ');

  let chatId = '';
  let chatName = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    console.log(pc.dim('  Fetching the chat ID from Telegram…'));
    const updates = await telegramGetUpdates(token);
    if (!updates.ok) {
      console.log(pc.yellow(`  Couldn't reach Telegram: ${updates.error}.`));
      const retry = (await askUser('  Press Enter to try again, type "skip" to skip > ')).toLowerCase().trim();
      if (retry === 'skip') break;
      continue;
    }
    // Prefer group/supergroup chats. Fall back to most recent chat
    // of any type — that's still useful (private DM with the bot
    // works too).
    const groupHit = updates.chats.find((c) => c.type === 'group' || c.type === 'supergroup');
    const hit = groupHit ?? updates.chats[updates.chats.length - 1];
    if (hit) {
      chatId = hit.id;
      chatName = hit.name;
      console.log(pc.green(`  ✓ Chat found: "${chatName}" (id ${chatId})`));
      break;
    }
    console.log(pc.yellow('  No recent messages found yet. Make sure you sent a message in the group AFTER adding the bot.'));
    const retry = (await askUser('  Press Enter to try again, type "skip" to skip > ')).toLowerCase().trim();
    if (retry === 'skip') break;
  }
  if (!chatId) {
    console.log(pc.yellow('  Skipping chat-ID detection. Your bot token is saved; you can add the chat ID later.'));
    // Still save the token — partial config is better than none.
    writeTelegramConfig(options.projectDir, { token, chatId: '' });
    return { telegramConfigured: false };
  }

  console.log();
  console.log(pc.bold('  Step 3 of 3 — Saving config'));
  const written = writeTelegramConfig(options.projectDir, { token, chatId });
  if (!written) {
    console.log(pc.red('  Couldn\'t write to .instar/config.json. Your bot is created but not wired up yet.'));
    return { telegramConfigured: false };
  }
  console.log(pc.green('  ✓ Telegram is set up.'));
  console.log(pc.dim(`  Your agent will message you in "${chatName}" once the server starts.`));
  return { telegramConfigured: true };
}

interface TelegramVerifyResult {
  ok: boolean;
  username: string;
  error: string;
}

async function telegramGetMe(token: string): Promise<TelegramVerifyResult> {
  try {
    const url = `https://api.telegram.org/bot${encodeURIComponent(token)}/getMe`;
    const res = await telegramFetch(url);
    const data = (await res.json()) as { ok: boolean; description?: string; result?: { username?: string } };
    if (!data.ok) return { ok: false, username: '', error: data.description || 'invalid token' };
    return { ok: true, username: data.result?.username || 'unknown', error: '' };
  } catch (err) {
    return { ok: false, username: '', error: err instanceof Error ? err.message : String(err) };
  }
}

interface TelegramChat {
  id: string;
  type: string;
  name: string;
}

interface TelegramUpdatesResult {
  ok: boolean;
  chats: TelegramChat[];
  error: string;
}

async function telegramGetUpdates(token: string): Promise<TelegramUpdatesResult> {
  try {
    const url = `https://api.telegram.org/bot${encodeURIComponent(token)}/getUpdates`;
    const res = await telegramFetch(url);
    const data = (await res.json()) as {
      ok: boolean;
      description?: string;
      result?: Array<{ message?: { chat?: { id?: number; type?: string; title?: string; first_name?: string; username?: string } } }>;
    };
    if (!data.ok) return { ok: false, chats: [], error: data.description || 'getUpdates failed' };
    const chats: TelegramChat[] = (data.result || [])
      .map((u) => u.message?.chat)
      .filter((c): c is NonNullable<typeof c> => !!c && typeof c.id === 'number')
      .map((c) => ({
        id: String(c.id!),
        type: c.type || 'private',
        name: c.title || c.first_name || c.username || `chat ${c.id}`,
      }));
    return { ok: true, chats, error: '' };
  } catch (err) {
    return { ok: false, chats: [], error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Persist a Telegram messaging entry into .instar/config.json's
 * messaging[]. Replaces any existing telegram entry. Returns true on
 * success.
 */
function writeTelegramConfig(projectDir: string, params: { token: string; chatId: string }): boolean {
  const configPath = path.join(projectDir, '.instar', 'config.json');
  try {
    const raw = fs.readFileSync(configPath, 'utf-8');
    const config = JSON.parse(raw) as { messaging?: Array<{ type: string; enabled?: boolean; config?: Record<string, unknown> }> };
    config.messaging = (config.messaging || []).filter((m) => m.type !== 'telegram');
    config.messaging.push({
      type: 'telegram',
      enabled: true,
      config: {
        token: params.token,
        chatId: params.chatId,
        pollIntervalMs: 2000,
        stallTimeoutMinutes: 5,
      },
    });
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
    return true;
  } catch {
    return false;
  }
}
