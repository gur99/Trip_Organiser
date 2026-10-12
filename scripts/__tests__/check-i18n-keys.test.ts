import { describe, expect, it } from "vitest";

import {
  compareCatalogs,
  flattenMessages,
  messageArguments,
} from "../check-i18n-keys.mjs";

describe("flattenMessages", () => {
  it("flattens nested namespaces into dotted keys", () => {
    expect(flattenMessages({ a: { b: "x", c: { d: "y" } }, e: "z" })).toEqual({
      "a.b": "x",
      "a.c.d": "y",
      e: "z",
    });
  });
});

describe("messageArguments", () => {
  it("returns top-level ICU arguments only", () => {
    expect(messageArguments("Hi {name}")).toEqual(["name"]);
    expect(
      messageArguments(
        "{count, plural, one {# tent for {owner}} other {# tents}}",
      ),
    ).toEqual(["count"]);
    expect(messageArguments("No arguments")).toEqual([]);
  });
});

describe("compareCatalogs", () => {
  it("accepts matching catalogs", () => {
    expect(
      compareCatalogs({
        en: { a: { b: "Hi {name}" } },
        he: { a: { b: "שלום {name}" } },
      }),
    ).toEqual([]);
  });

  it("reports missing, extra and empty keys", () => {
    const problems = compareCatalogs({
      en: { a: "A", b: "B" },
      he: { a: " ", c: "C" },
    });
    expect(problems).toEqual(
      expect.arrayContaining([
        '[he] missing key "b"',
        '[he] empty message "a"',
        '[he] extra key "c" not present in en',
      ]),
    );
  });

  it("reports mismatched ICU arguments", () => {
    const problems = compareCatalogs({
      en: { a: "Hi {name}" },
      he: { a: "שלום {nam}" },
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("arguments");
  });
});

describe("the real message catalogs", () => {
  it("are consistent", async () => {
    const { loadCatalogs } = await import("../check-i18n-keys.mjs");
    expect(compareCatalogs(loadCatalogs("messages"))).toEqual([]);
  });
});
