// A coin's badge: its first letter on a soft tint. Coin logos would have to load from other sites,
// which the page's security rules don't allow, so the badge stands in. The colour only tells badges
// apart; the symbol next to it always names the coin.
const HUES = 6;

export default function Avatar({ symbol, size = 24 }: { symbol: string; size?: number }) {
  const s = symbol.replace(/^\$/, "").trim() || "?";
  let n = 0;
  for (const ch of s.toUpperCase()) n = (n * 31 + (ch.codePointAt(0) ?? 0)) % 9973;
  return (
    <span className={`wc-av h${n % HUES}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.46) }} aria-hidden="true">
      {[...s][0].toUpperCase()}
    </span>
  );
}
