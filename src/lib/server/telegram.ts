import "server-only";

// The only place that talks to Telegram. The bot token is part of every request URL, so neither
// URLs nor raw fetch errors are ever logged, thrown or returned: errors carry only the method
// name and Telegram's error code.

const TIMEOUT_MS = 8_000;

export type BotConfig = { token: string; secret: string; site: string | null };

/** The bot's settings, or null when the bot isn't set up on this server (the webhook then 404s). */
export function botConfig(): BotConfig | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ?? "";
  // Token: "<bot id>:<key>". Secret: what Telegram allows in the header, and long enough to guess-proof.
  if (!/^\d{5,16}:[A-Za-z0-9_-]{30,64}$/.test(token)) return null;
  if (!/^[A-Za-z0-9_-]{32,256}$/.test(secret)) return null;
  return { token, secret, site: publicSite() };
}

/** The site's public address, for "Open the full check" buttons. Telegram only takes https links. */
function publicSite(): string | null {
  const raw = process.env.PUBLIC_SITE_URL?.trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" ? u.origin : null;
  } catch {
    return null;
  }
}

// Tests point the bot at a fake Telegram on this machine. Nothing else is accepted, so a bad
// setting can never send the token to another server.
function apiBase(): string {
  const o = process.env.TELEGRAM_API_BASE?.trim();
  if (o && /^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(o)) return o;
  return "https://api.telegram.org";
}

export class TelegramError extends Error {
  constructor(
    public method: string,
    public code: number,
    public retryAfter: number | null,
  ) {
    super(`Telegram ${method} failed (${code})`);
    this.name = "TelegramError";
  }
}

type Envelope<T> = { ok: boolean; result?: T; error_code?: number; parameters?: { retry_after?: number } };

/** Calls a Bot API method. Retries once if Telegram asks us to wait a few seconds. */
export async function tg<T = unknown>(token: string, method: string, params: Record<string, unknown>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${apiBase()}/bot${token}/${method}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
    } catch {
      throw new TelegramError(method, 0, null); // the cause may include the URL, so it's dropped
    }
    const body = (await res.json().catch(() => null)) as Envelope<T> | null;
    if (body?.ok) return body.result as T;
    const code = body?.error_code ?? res.status;
    const wait = body?.parameters?.retry_after ?? null;
    if (code === 429 && wait !== null && wait <= 5 && attempt === 0) {
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    throw new TelegramError(method, code, wait);
  }
}
