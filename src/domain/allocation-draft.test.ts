import { describe, expect, it } from "vitest";

import {
  bringTheRest,
  draftChanges,
  draftFrom,
  draftRemaining,
  removeShare,
  setDraftQuantity,
  statusResets,
  stepperMax,
} from "./allocation-draft";

// Chairs needing 6: A brings 2 (Packed), B brings 1 (Ready); 3 remain.
const saved = [
  { userId: "a", quantity: 2, status: "packed" as const },
  { userId: "b", quantity: 1, status: "ready" as const },
];
const required = 6;

describe("steppers", () => {
  it("start from the saved shares", () => {
    expect(draftFrom(saved)).toEqual({ a: 2, b: 1 });
    expect(draftRemaining(required, draftFrom(saved))).toBe(3);
  });

  it("are capped at the participant's share plus what remains", () => {
    const draft = draftFrom(saved);
    expect(stepperMax(required, draft, "a")).toBe(5);
    expect(stepperMax(required, draft, "c")).toBe(3);
    const claimed = setDraftQuantity(required, draft, "c", 3);
    expect(stepperMax(required, claimed, "a")).toBe(2);
    expect(stepperMax(required, claimed, "c")).toBe(3);
  });

  it("clamp values below 0 and above the cap", () => {
    const draft = draftFrom(saved);
    expect(setDraftQuantity(required, draft, "c", 9)).toMatchObject({ c: 3 });
    expect(setDraftQuantity(required, draft, "a", -2)).toMatchObject({ a: 0 });
  });

  it("free units released by one participant for another", () => {
    const released = setDraftQuantity(required, draftFrom(saved), "a", 0);
    expect(stepperMax(required, released, "b")).toBe(6);
  });
});

describe("draftChanges (one atomic Save, D50)", () => {
  it("sends only changed shares, with the quantity the user saw", () => {
    let draft = draftFrom(saved);
    draft = setDraftQuantity(required, draft, "a", 0);
    draft = setDraftQuantity(required, draft, "c", 4);
    expect(draftChanges(saved, draft)).toEqual([
      { userId: "a", quantity: 0, expectedQuantity: 2 },
      { userId: "c", quantity: 4, expectedQuantity: 0 },
    ]);
  });

  it("is empty when nothing changed", () => {
    expect(draftChanges(saved, draftFrom(saved))).toEqual([]);
    expect(draftChanges(saved, { ...draftFrom(saved), z: 0 })).toEqual([]);
  });
});

describe("statusResets (the warning before Save)", () => {
  it("names Ready or Packed shares that would grow", () => {
    const draft = setDraftQuantity(required, draftFrom(saved), "a", 3);
    expect(statusResets(saved, draft)).toEqual([saved[0]]);
  });

  it("ignores decreases and Not ready shares", () => {
    const draft = setDraftQuantity(required, draftFrom(saved), "b", 0);
    expect(statusResets(saved, draft)).toEqual([]);
    const fresh = [{ userId: "c", quantity: 1, status: "not_ready" as const }];
    expect(statusResets(fresh, { c: 3 })).toEqual([]);
  });
});

describe("quick actions", () => {
  it("I'll bring the rest / Assign remaining to…", () => {
    expect(bringTheRest(required, saved, "b")).toEqual({
      userId: "b",
      quantity: 4,
      expectedQuantity: 1,
    });
    expect(bringTheRest(required, saved, "c")).toEqual({
      userId: "c",
      quantity: 3,
      expectedQuantity: 0,
    });
    expect(bringTheRest(3, saved, "c")).toBeNull();
  });

  it("Remove", () => {
    expect(removeShare(saved, "a")).toEqual({
      userId: "a",
      quantity: 0,
      expectedQuantity: 2,
    });
    expect(removeShare(saved, "c")).toBeNull();
  });
});
