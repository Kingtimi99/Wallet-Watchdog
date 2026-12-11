import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// "Trojan Source" check: invisible and direction-changing characters can make code read
// differently from how it runs, or hide text in it. None may appear in this project's files.
// Code points are written as numbers, so this file contains none of them itself.
const HIDDEN: [number, number][] = [
  [0x00ad, 0x00ad], // soft hyphen
  [0x200b, 0x200f], // zero-width space and joiners, left/right-to-left marks
  [0x2028, 0x2029], // line and paragraph separators
  [0x202a, 0x202e], // direction embeddings and overrides
  [0x2060, 0x2064], // word joiner and invisible operators
  [0x2066, 0x2069], // direction isolates
  [0xfeff, 0xfeff], // byte-order mark
  [0xe0000, 0xe007f], // tag characters
];
const isHidden = (cp: number) => HIDDEN.some(([a, b]) => cp >= a && cp <= b);

const ROOT = process.cwd();
const SKIP = new Set(["node_modules", ".next", ".git"]);
// public/samples holds saved API answers (data, not code); the app cleans those when it shows them.
const SKIP_PATHS = new Set([join("public", "samples")]);
const CHECKED = /\.(ts|tsx|mjs|js|json|md|css|txt|yml|yaml)$/;
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (SKIP.has(e.name) || SKIP_PATHS.has(relative(ROOT, p))) return [];
    return e.isDirectory() ? files(p) : CHECKED.test(e.name) || e.name === ".npmrc" ? [p] : [];
  });
}

describe("source files", () => {
  it("contain no invisible or direction-changing characters", () => {
    const found: string[] = [];
    for (const f of files(ROOT)) {
      readFileSync(f, "utf8").split("\n").forEach((line, i) => {
        const cps = [...line].map((c) => c.codePointAt(0) ?? 0).filter(isHidden);
        if (cps.length) found.push(`${relative(ROOT, f)}:${i + 1} U+${cps[0].toString(16).toUpperCase()}`);
      });
    }
    expect(found).toEqual([]);
  });

  it("covers code, docs, workflows and settings, but not saved API data", () => {
    const scanned = new Set(files(ROOT).map((f) => relative(ROOT, f).split("\\").join("/")));
    for (const f of ["src/lib/text.ts", "SECURITY.md", ".github/workflows/checks.yml", ".npmrc", "public/.well-known/security.txt"]) {
      expect(scanned.has(f), f).toBe(true);
    }
    expect(scanned.has("public/samples/meme.json")).toBe(false);
  });
});
