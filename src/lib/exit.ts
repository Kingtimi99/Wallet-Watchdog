// "What could I actually sell this for?"
//
// We picture all the money waiting to buy a coin (the SOL and dollar coins sitting in its
// trading pools) as one simple pool where both sides are worth the same. Selling V dollars
// of the coin into a pool with B dollars waiting on the buy side pays out
//
//     proceeds = B × V / (B + V)
//
// which is the standard "constant product" pool formula (x × y = k), written in dollars.
// Small sales barely move the price; selling as much as the pool holds loses half.
// Real pools that concentrate their money near the current price can do better for small
// sales, so treat this as a cautious estimate. Trading fees are not included.

export function proceeds(valueUsd: number, buyerUsd: number): number {
  if (!(valueUsd > 0) || !(buyerUsd > 0)) return 0;
  return (buyerUsd * valueUsd) / (buyerUsd + valueUsd);
}

/** How far below the screen price your average sale price lands, in percent. */
export function slidePct(valueUsd: number, buyerUsd: number): number {
  if (!(valueUsd > 0)) return 0;
  if (!(buyerUsd > 0)) return 100;
  return (valueUsd / (buyerUsd + valueUsd)) * 100;
}

/** Dollars lost to the price slide when selling `sellUsd` all at once. */
export function slideCost(sellUsd: number, buyerUsd: number): number {
  if (!(sellUsd > 0)) return 0;
  return sellUsd - proceeds(sellUsd, buyerUsd);
}

/** The biggest single sale that keeps the slide at or below `maxSlidePct` percent. */
export function safeChunk(buyerUsd: number, maxSlidePct = 1): number {
  if (!(buyerUsd > 0)) return 0;
  const s = maxSlidePct / 100;
  return (buyerUsd * s) / (1 - s);
}
