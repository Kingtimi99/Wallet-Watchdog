// Protections for the API route, kept free of secrets so they can be unit-tested.
//
// - clientIp: who is asking. On Vercel, x-forwarded-for is written by the platform (a value sent
//   by the client is replaced), so it identifies the visitor. Elsewhere it can be faked, which is
//   why the route also has limits for all visitors together.
// - isCrossSite: browsers label every request with where it came from (Sec-Fetch-Site).
//   Refusing "cross-site" stops other websites from spending this app's API quota through their
//   visitors' browsers. Tools like curl send no label and are still rate-limited.
// - createLimiter: fixed-window counters kept in memory.

export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || headers.get("x-real-ip")?.trim() || "";
  return /^[0-9A-Fa-f:.]{2,45}$/.test(ip) ? ip : "unknown";
}

export function isCrossSite(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  return site !== null && site !== "same-origin" && site !== "none";
}

export type Limiter = { take(key: string, now: number): boolean };

/**
 * Allows `limit` events per key in each window of `windowMs`. When it already tracks `maxKeys`
 * keys it drops expired ones, and if it's still full it refuses new keys instead of forgetting
 * old ones, so flooding it with fake visitors can't reset anyone's limit.
 */
export function createLimiter({ limit, windowMs, maxKeys = 10_000 }: { limit: number; windowMs: number; maxKeys?: number }): Limiter {
  const windows = new Map<string, { count: number; reset: number }>();
  return {
    take(key, now) {
      let w = windows.get(key);
      if (!w || now >= w.reset) {
        if (!w && windows.size >= maxKeys) {
          for (const [k, v] of windows) if (now >= v.reset) windows.delete(k);
          if (windows.size >= maxKeys) return false;
        }
        w = { count: 0, reset: now + windowMs };
        windows.set(key, w);
      }
      w.count += 1;
      return w.count <= limit;
    },
  };
}

/**
 * The origin of a browser extension page (Chrome, Edge, Brave, Firefox), or null. Only the
 * quick-verdict route answers these: an extension is something the person chose to install,
 * unlike a website they happen to visit. Anyone can fake this header outside a browser, so the
 * usual per-visitor and global limits still apply.
 */
export function extensionOrigin(headers: Headers): string | null {
  const origin = headers.get("origin");
  return origin && /^(chrome-extension|moz-extension):\/\/[A-Za-z0-9-]{8,64}$/.test(origin) ? origin : null;
}
