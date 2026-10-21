import { describe, expect, it } from "vitest";

import { changedFields, mergeLatest } from "./field-changes";

const opened = {
  title: "Book the jeep",
  description: null as string | null,
  dueDate: "2026-11-01" as string | null,
  assigneeId: "olivia" as string | null,
};

describe("changedFields", () => {
  it("returns only what the user changed", () => {
    expect(changedFields(opened, { ...opened, title: "Book the 4x4" })).toEqual(
      { title: "Book the 4x4" },
    );
  });

  it("includes fields that were cleared", () => {
    expect(changedFields(opened, { ...opened, dueDate: null })).toEqual({
      dueDate: null,
    });
  });

  it("is empty when nothing changed (or a change was undone)", () => {
    expect(changedFields(opened, { ...opened })).toEqual({});
  });
});

describe("mergeLatest", () => {
  it("takes other people's newer values for untouched fields and keeps the user's edits", () => {
    const draft = { ...opened, title: "Book the 4x4" };
    const latest = { ...opened, dueDate: "2026-10-30", assigneeId: "ethan" };
    const merged = mergeLatest(opened, draft, latest);
    expect(merged.draft).toEqual({
      title: "Book the 4x4",
      description: null,
      dueDate: "2026-10-30",
      assigneeId: "ethan",
    });
    expect(merged.base).toEqual(latest);
    // The next save still sends only the user's own edit.
    expect(changedFields(merged.base, merged.draft)).toEqual({
      title: "Book the 4x4",
    });
  });

  it("keeps the user's edit of a field someone else also changed (last save wins)", () => {
    const draft = { ...opened, title: "Mine" };
    const latest = { ...opened, title: "Theirs" };
    expect(mergeLatest(opened, draft, latest).draft.title).toBe("Mine");
  });
});
