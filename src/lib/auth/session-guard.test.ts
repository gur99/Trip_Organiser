import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

function serverActionFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const fullPath = path.join(directory, entry);
    if (statSync(fullPath).isDirectory()) return serverActionFiles(fullPath);
    if (!/\.tsx?$/.test(entry)) return [];
    const source = readFileSync(fullPath, "utf8");
    return /^\s*["']use server["']/.test(source) ? [fullPath] : [];
  });
}

describe("server actions", () => {
  const files = serverActionFiles("src");

  it("are found", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)("%s authorizes users with requireActiveUser()", (file) => {
    const source = readFileSync(file, "utf8");
    // getCurrentUser() only checks the token signature; it may be used solely to
    // tell signed-in from signed-out callers, followed by requireActiveUser().
    const signatureOnlyUses = [...source.matchAll(/getCurrentUser\(\)/g)]
      .length;
    const activeChecks = [...source.matchAll(/requireActiveUser\(\)/g)].length;
    expect(activeChecks).toBeGreaterThanOrEqual(signatureOnlyUses);
    expect(source).not.toMatch(/getSession\(\)/);
  });
});
