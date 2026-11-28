import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// mascot.tsx requires PNGs, which vitest cannot load, so the test reads its source.
const lib = fileURLToPath(new URL("../src/lib/", import.meta.url));
const source = readFileSync(`${lib}mascot.tsx`, "utf8");

describe("mascot pictures", () => {
  it("every required picture exists at 1x, 2x and 3x", () => {
    const paths = [...source.matchAll(/require\("([^"]+\.png)"\)/g)].map((m) => m[1]!);
    expect(paths.length).toBeGreaterThan(0);
    for (const p of paths) {
      for (const suffix of ["", "@2x", "@3x"]) {
        expect(existsSync(lib + p.replace(/\.png$/, `${suffix}.png`)), `${p} ${suffix || "1x"}`).toBe(true);
      }
    }
  });
  it("every mood has pictures", () => {
    for (const mood of ["idle", "sporty", "tired", "resting", "happy", "calm"]) {
      expect(source).toMatch(new RegExp(`\\n  ${mood}: [A-Z]+,`));
    }
  });
});
