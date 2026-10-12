#!/usr/bin/env node
// Fails when the translation files drift apart: every locale must define exactly
// the same keys, and each message must use the same ICU arguments ({name}, {count}…).
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Flattens nested messages into { "a.b.c": "text" }. */
export function flattenMessages(messages, prefix = "") {
  const result = {};
  for (const [key, value] of Object.entries(messages)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object") {
      Object.assign(result, flattenMessages(value, fullKey));
    } else {
      result[fullKey] = String(value);
    }
  }
  return result;
}

/** Top-level ICU argument names used in a message, e.g. "Hi {name}" → ["name"]. */
export function messageArguments(message) {
  const args = new Set();
  let depth = 0;
  for (let i = 0; i < message.length; i++) {
    const char = message[i];
    if (char === "{") {
      if (depth === 0) {
        const match = /^\{\s*([\p{L}\p{N}_]+)/u.exec(message.slice(i));
        if (match) args.add(match[1]);
      }
      depth++;
    } else if (char === "}") {
      depth = Math.max(0, depth - 1);
    }
  }
  return [...args].sort();
}

/**
 * Compares locales against the reference locale.
 * @param {Record<string, object>} catalogs locale → messages
 * @param {string} reference locale whose keys are the source of truth
 * @returns {string[]} human-readable problems (empty when consistent)
 */
export function compareCatalogs(catalogs, reference = "en") {
  const problems = [];
  const referenceFlat = flattenMessages(catalogs[reference] ?? {});

  for (const [locale, messages] of Object.entries(catalogs)) {
    if (locale === reference) continue;
    const flat = flattenMessages(messages);

    for (const key of Object.keys(referenceFlat)) {
      if (!(key in flat)) {
        problems.push(`[${locale}] missing key "${key}"`);
        continue;
      }
      if (flat[key].trim() === "") {
        problems.push(`[${locale}] empty message "${key}"`);
      }
      const expected = messageArguments(referenceFlat[key]).join(",");
      const actual = messageArguments(flat[key]).join(",");
      if (expected !== actual) {
        problems.push(
          `[${locale}] "${key}" uses arguments {${actual}} but ${reference} uses {${expected}}`,
        );
      }
    }
    for (const key of Object.keys(flat)) {
      if (!(key in referenceFlat)) {
        problems.push(
          `[${locale}] extra key "${key}" not present in ${reference}`,
        );
      }
    }
  }
  return problems;
}

/** @returns {Record<string, object>} locale → messages */
export function loadCatalogs(directory) {
  /** @type {Record<string, object>} */
  const catalogs = {};
  for (const file of readdirSync(directory)) {
    if (!file.endsWith(".json")) continue;
    catalogs[path.basename(file, ".json")] = JSON.parse(
      readFileSync(path.join(directory, file), "utf8"),
    );
  }
  return catalogs;
}

const isCli = process.argv[1] === fileURLToPath(import.meta.url);
if (isCli) {
  const directory = path.resolve(process.argv[2] ?? "messages");
  const catalogs = loadCatalogs(directory);
  const problems = compareCatalogs(catalogs);
  if (problems.length > 0) {
    console.error(`Translation check failed (${problems.length}):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(
    `Translations OK: ${Object.keys(catalogs).join(", ")} have matching keys and arguments.`,
  );
}
