// Checks what someone typed into the address box before anything is sent anywhere.
// Beginners sometimes paste the wrong thing. Pasting a recovery phrase into a website is how
// many people lose their money, so that case is caught in the browser and the box is cleared.

/** A Solana wallet address: 32 to 44 base58 characters. */
export const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export const SECRET_WARNING =
  "That looks like a secret recovery phrase or private key, so we cleared it and sent it nowhere. Never paste it into a website or share it with anyone: whoever has it controls the money. Wallet Checkup only needs your public address.";

export type InputProblem = { message: string; secret: boolean };

/** A recovery phrase (12 or more plain words) or a private key (a long base58 string, or a list of numbers). */
export function looksSecret(raw: string): boolean {
  const text = raw.trim();
  if (!text) return false;
  // Phrases are often copied from a numbered backup ("1. word 2. word") or with commas.
  const words = text.split(/[\s,]+/).filter((w) => w && !/^\d+[.)]?$/.test(w));
  if (words.length >= 12 && words.every((w) => /^[a-z]+$/i.test(w))) return true;
  if (/^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(text)) return true; // a base58 private key
  if (/^\[\s*\d{1,3}(\s*,\s*\d{1,3}){31,}\s*,?\s*\]$/.test(text)) return true; // a key file's list of numbers
  return false;
}

/** Null when the text is a Solana address; otherwise what to tell the person. */
export function checkAddressInput(raw: string): InputProblem | null {
  const text = raw.trim();
  if (!text) return { message: "Paste a Solana wallet address first, or try one of the real wallets below.", secret: false };
  if (looksSecret(text)) return { message: SECRET_WARNING, secret: true };
  if (SOLANA_ADDRESS.test(text)) return null;
  if (/^0x[0-9a-f]{40}$/i.test(text)) {
    return {
      message: "That's an Ethereum-style address (it starts with 0x). Wallet Checkup reads Solana wallets only. In your wallet app, switch to Solana and copy that address instead.",
      secret: false,
    };
  }
  if (/^[a-z0-9-]+\.sol$/i.test(text)) {
    return { message: "Wallet names ending in .sol aren't supported yet. Paste the address itself: 32 to 44 letters and numbers.", secret: false };
  }
  return { message: "That doesn't look like a Solana wallet address. It should be 32 to 44 letters and numbers, like the examples below.", secret: false };
}
