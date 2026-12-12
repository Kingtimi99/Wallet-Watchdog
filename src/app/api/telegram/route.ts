import { createHash, timingSafeEqual } from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";
import {
  coinReply, failReply, findAddresses, helpReply, looksSecretInGroup, parseCommand, SECRET_WARNING_BOT, walletReply,
  type BotReply,
} from "@/lib/bot";
import { looksSecret } from "@/lib/input";
import { CheckError, checkCoin, checkWallet } from "@/lib/server/checks";
import { createLimiter } from "@/lib/server/guard";
import { botConfig, tg, type BotConfig } from "@/lib/server/telegram";

// The Telegram bot's webhook. Telegram POSTs each new message here with our secret in a header.
// We answer at once (so Telegram doesn't resend), then run the check and reply with sendMessage.
//
// - Private chat: any coin or wallet address (or a link holding one) gets a verdict.
// - Group: every coin address posted gets a verdict. Wallets only on an explicit /check, so the
//   bot never puts a wallet on show that nobody asked about. Anything that isn't a coin is ignored.
// - Read-only, like the site: the bot never asks for keys and warns anyone who pastes one.

export const maxDuration = 60; // a wallet check can take a while; this covers the work in after()

const MAX_BODY = 64 * 1024;
const COOLDOWN_MS = 10 * 60_000;

type Entity = { type: string; url?: string };
type Message = {
  message_id: number;
  message_thread_id?: number;
  is_topic_message?: boolean;
  from?: { id: number; is_bot: boolean };
  chat: { id: number; type: string };
  text?: string;
  caption?: string;
  entities?: Entity[];
  caption_entities?: Entity[];
};
type Update = { update_id: number; message?: Message };

// Telegram may send an update again if our answer was slow; each is handled once.
const seen = new Set<number>();
function firstTime(id: number): boolean {
  if (seen.has(id)) return false;
  seen.add(id);
  if (seen.size > 2_000) seen.delete(seen.values().next().value as number);
  return true;
}

// Per chat: 6 checks a minute in a private chat, 10 in a group. Plus, in groups, each coin is
// checked at most once every 10 minutes, so a coin shilled over and over doesn't flood the chat.
const privateLimit = createLimiter({ limit: 6, windowMs: 60_000, maxKeys: 20_000 });
const groupLimit = createLimiter({ limit: 10, windowMs: 60_000, maxKeys: 20_000 });
const lastChecked = new Map<string, number>();
function coolingDown(chat: number, address: string, now: number): boolean {
  const key = `${chat}:${address}`;
  const at = lastChecked.get(key);
  if (at !== undefined && now - at < COOLDOWN_MS) return true;
  lastChecked.delete(key);
  if (lastChecked.size >= 20_000) lastChecked.delete(lastChecked.keys().next().value as string);
  lastChecked.set(key, now);
  return false;
}

/** Compares the secret header in constant time (hashing first evens out the lengths). */
function rightSecret(given: string | null, secret: string): boolean {
  if (!given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}

// The bot's own @name, so "/check@OtherBot" in a group is left for the other bot.
let username: Promise<string | null> | null = null;
function botUsername(cfg: BotConfig): Promise<string | null> {
  username ??= tg<{ username?: string }>(cfg.token, "getMe", {})
    .then((me) => me.username ?? null)
    .catch(() => {
      username = null; // try again next time
      return null;
    });
  return username;
}

const empty = () => new NextResponse(null, { status: 200, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  const cfg = botConfig();
  if (!cfg) return new NextResponse(null, { status: 404 });
  if (!rightSecret(request.headers.get("x-telegram-bot-api-secret-token"), cfg.secret)) {
    return new NextResponse(null, { status: 401 });
  }
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) return new NextResponse(null, { status: 413 });
  const raw = await request.text();
  if (raw.length > MAX_BODY) return new NextResponse(null, { status: 413 });

  let update: Update;
  try {
    update = JSON.parse(raw) as Update;
  } catch {
    return empty(); // not something Telegram would send; nothing to retry
  }
  if (typeof update?.update_id !== "number" || !firstTime(update.update_id)) return empty();
  const msg = update.message;
  if (!msg || typeof msg.chat?.id !== "number" || msg.from?.is_bot) return empty();

  after(() => handle(msg, cfg).catch(() => {})); // failures are dropped quietly: no token, no chat ids in logs
  return empty();
}

async function handle(msg: Message, cfg: BotConfig) {
  const kind = msg.chat.type;
  if (kind !== "private" && kind !== "group" && kind !== "supergroup") return; // not channels
  const inGroup = kind !== "private";
  const text = (msg.text ?? msg.caption ?? "").slice(0, 4_096);
  // Links behind words ("check this") carry their address in the entity, not the text.
  const hidden = [...(msg.entities ?? []), ...(msg.caption_entities ?? [])]
    .filter((e) => e.type === "text_link" && typeof e.url === "string")
    .map((e) => e.url as string)
    .join(" ");
  const reply = (r: BotReply) => send(cfg, msg, r);
  const now = Date.now();

  if (inGroup ? looksSecretInGroup(text) : looksSecret(text)) {
    return reply({ text: SECRET_WARNING_BOT, button: null });
  }

  const cmd = text.startsWith("/") ? parseCommand(text, await botUsername(cfg)) : null;
  if (cmd && (cmd.name === "start" || cmd.name === "help")) return reply(helpReply(inGroup, cfg.site));

  let addresses: string[];
  let wallets: boolean; // may a non-coin address be checked as a wallet?
  if (cmd?.name === "check") {
    addresses = findAddresses(cmd.rest);
    wallets = true;
    if (!addresses.length) return reply({ text: "Send /check followed by a coin or wallet address.", button: null });
  } else if (text.startsWith("/") && !cmd) {
    return; // a command for another bot: not ours to answer
  } else if (cmd) {
    if (!inGroup) return reply(helpReply(false, cfg.site));
    return; // someone else's command
  } else {
    addresses = findAddresses(`${text} ${hidden}`);
    wallets = !inGroup;
    if (!addresses.length) {
      if (!inGroup && text.trim()) return reply({ text: "Send me a Solana coin or wallet address, or a link with one in it.", button: null });
      return;
    }
  }

  // Groups: posting the same coin again within 10 minutes is quietly skipped.
  if (inGroup && !cmd) addresses = addresses.filter((a) => !coolingDown(msg.chat.id, a, now));

  for (const address of addresses) {
    if (!(inGroup ? groupLimit : privateLimit).take(String(msg.chat.id), now)) {
      if (!inGroup) await reply(failReply("limited", address));
      return;
    }
    const answer = await check(address, wallets, cfg.site, now);
    // In groups, a failed automatic check stays silent; asked-for checks always get an answer.
    if (answer.ok || !inGroup || cmd) await reply(answer.reply);
  }
}

async function check(address: string, wallets: boolean, site: string | null, now: number): Promise<{ ok: boolean; reply: BotReply }> {
  try {
    return { ok: true, reply: coinReply(await checkCoin(address, now), site) };
  } catch (e) {
    const reason = e instanceof CheckError ? e.reason : "unreachable";
    if (reason !== "notfound" || !wallets) return { ok: false, reply: failReply(reason, address) };
  }
  // Not a coin: treat it as a wallet.
  try {
    return { ok: true, reply: walletReply(await checkWallet(address, now), site) };
  } catch (e) {
    return { ok: false, reply: failReply(e instanceof CheckError ? e.reason : "unreachable", address) };
  }
}

function send(cfg: BotConfig, msg: Message, r: BotReply) {
  return tg(cfg.token, "sendMessage", {
    chat_id: msg.chat.id,
    ...(msg.is_topic_message && msg.message_thread_id ? { message_thread_id: msg.message_thread_id } : {}),
    text: r.text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true },
    ...(r.button ? { reply_markup: { inline_keyboard: [[r.button]] } } : {}),
  });
}
