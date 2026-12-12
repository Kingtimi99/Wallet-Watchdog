import { describe, expect, it } from "vitest";
import { checkAddressInput, looksSecret, SECRET_WARNING } from "@/lib/input";

// The well-known BIP39 test phrase (all-zero entropy). Not anyone's wallet.
const TEST_PHRASE = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const ADDRESS = "9K2hYKANAxrFUWcGvqjd1vwdreVAJC7rCB2whzBsmKoX";

describe("address box checks", () => {
  it("accepts a Solana address", () => {
    expect(checkAddressInput(ADDRESS)).toBeNull();
    expect(checkAddressInput(`  ${ADDRESS}\n`)).toBeNull();
    expect(looksSecret(ADDRESS)).toBe(false);
  });

  it("asks for an address when the box is empty", () => {
    expect(checkAddressInput("   ")?.message).toMatch(/^Paste a Solana wallet address first/);
  });

  it("catches recovery phrases, however they were copied", () => {
    expect(looksSecret(TEST_PHRASE)).toBe(true);
    expect(looksSecret(TEST_PHRASE.split(" ").map((w, i) => `${i + 1}. ${w}`).join("\n"))).toBe(true);
    expect(looksSecret(`${TEST_PHRASE} ${TEST_PHRASE}`.split(" ").join(", "))).toBe(true);
    expect(checkAddressInput(TEST_PHRASE)).toEqual({ message: SECRET_WARNING, secret: true });
  });

  it("catches private keys", () => {
    const base58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
    const fakeKey = Array.from({ length: 88 }, (_, i) => base58[(i * 7) % base58.length]).join("");
    expect(looksSecret(fakeKey)).toBe(true);
    expect(looksSecret(`[${Array.from({ length: 64 }, (_, i) => i * 3).join(",")}]`)).toBe(true);
  });

  it("doesn't mistake short text for a secret", () => {
    expect(looksSecret("my wallet")).toBe(false);
    expect(checkAddressInput("my wallet")?.secret).toBe(false);
  });

  it("explains Ethereum addresses and .sol names", () => {
    expect(checkAddressInput("0x52908400098527886E0F7030069857D2E4169EE7")?.message).toMatch(/Ethereum address/);
    expect(checkAddressInput("example.sol")?.message).toMatch(/\.sol names aren't supported yet/);
    expect(checkAddressInput("hello")?.message).toMatch(/doesn't look like a Solana wallet address/);
  });
});
