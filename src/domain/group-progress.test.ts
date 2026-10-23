import { describe, expect, it } from "vitest";

import {
  ALLOCATION_STATUSES,
  type AllocationStatus,
  groupProgress,
  type ItemLike,
  itemProgress,
  itemState,
  matchesFilter,
  nextStatus,
} from "./group-progress";

const share = (userId: string, quantity: number, status: AllocationStatus) => ({
  userId,
  quantity,
  status,
});

/** mulberry32: seeded, so a failing case can be replayed. */
function generator(seed: number) {
  let state = seed;
  return (n: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

/** A random valid item: 1–12 required, up to 4 shares that never exceed it. */
function randomItem(random: (n: number) => number): ItemLike {
  const quantityRequired = 1 + random(12);
  let left = quantityRequired;
  const allocations = [];
  for (const userId of ["a", "b", "c", "d"]) {
    if (left === 0 || random(3) === 0) continue;
    const quantity = 1 + random(left);
    left -= quantity;
    allocations.push(share(userId, quantity, ALLOCATION_STATUSES[random(3)]));
  }
  return { quantityRequired, allocations };
}

describe("PRD §7.2 examples", () => {
  it("A: a tent needing 4 split 2 + 1 + 1 has nothing remaining", () => {
    const tent = {
      quantityRequired: 4,
      allocations: [
        share("a", 2, "not_ready"),
        share("b", 1, "not_ready"),
        share("c", 1, "not_ready"),
      ],
    };
    expect(itemProgress(tent)).toMatchObject({ assigned: 4, remaining: 0 });
    expect(itemState(tent)).toBe("not_ready");
  });

  it("B: one person brings all 4", () => {
    const tent = { quantityRequired: 4, allocations: [share("a", 4, "ready")] };
    expect(itemProgress(tent)).toMatchObject({ assigned: 4, remaining: 0 });
    expect(itemState(tent)).toBe("ready");
  });

  it("C: 6 chairs with 2 + 1 assigned leave 3 remaining (Partial)", () => {
    const chairs = {
      quantityRequired: 6,
      allocations: [share("a", 2, "packed"), share("b", 1, "packed")],
    };
    expect(itemProgress(chairs)).toMatchObject({
      assigned: 3,
      remaining: 3,
      packed: 3,
    });
    expect(itemState(chairs)).toBe("partial");
  });

  it("the tent: A 2 Packed + B 2 Ready shows Ready, with 2 of 4 packed", () => {
    const tent = {
      quantityRequired: 4,
      allocations: [share("a", 2, "packed"), share("b", 2, "ready")],
    };
    expect(itemState(tent)).toBe("ready");
    expect(itemProgress(tent)).toMatchObject({ packed: 2, ready: 2 });
    expect(groupProgress([tent])).toMatchObject({
      packed: 2,
      required: 4,
      packedShare: 0.5,
      complete: false,
    });
  });

  it("an item with no shares is Unassigned", () => {
    expect(itemState({ quantityRequired: 2, allocations: [] })).toBe(
      "unassigned",
    );
  });

  it("an item is Packed only when every required unit is packed", () => {
    expect(
      itemState({
        quantityRequired: 3,
        allocations: [share("a", 1, "packed"), share("b", 2, "packed")],
      }),
    ).toBe("packed");
  });
});

describe("group progress", () => {
  it("is explicit about an empty list: no share, never complete", () => {
    expect(groupProgress([])).toEqual({
      items: 0,
      required: 0,
      assigned: 0,
      unassigned: 0,
      notReady: 0,
      ready: 0,
      packed: 0,
      packedShare: null,
      complete: false,
    });
  });

  it("counts units, not items", () => {
    const progress = groupProgress([
      { quantityRequired: 4, allocations: [share("a", 4, "packed")] },
      { quantityRequired: 6, allocations: [share("a", 2, "ready")] },
    ]);
    expect(progress).toMatchObject({
      items: 2,
      required: 10,
      assigned: 6,
      unassigned: 4,
      ready: 2,
      packed: 4,
      packedShare: 0.4,
      complete: false,
    });
  });

  it("clamps an inconsistent snapshot instead of over-reporting readiness", () => {
    // Never stored (the database refuses it), but a client must not show > 100 %.
    const progress = itemProgress({
      quantityRequired: 2,
      allocations: [share("a", 2, "not_ready"), share("b", 3, "packed")],
    });
    expect(progress).toEqual({
      required: 2,
      assigned: 2,
      remaining: 0,
      notReady: 0,
      ready: 0,
      packed: 2,
    });
  });
});

describe("properties over 5,000 random items", () => {
  const random = generator(20261022);
  const items = Array.from({ length: 5000 }, () => randomItem(random));

  it("units always add up and never exceed the requirement", () => {
    for (const item of items) {
      const p = itemProgress(item);
      expect(p.notReady + p.ready + p.packed).toBe(p.assigned);
      expect(p.assigned + p.remaining).toBe(p.required);
      expect(p.packed).toBeLessThanOrEqual(p.assigned);
      expect(p.remaining).toBeGreaterThanOrEqual(0);
    }
  });

  it("the state matches the least prepared unit, and Packed means fully packed", () => {
    for (const item of items) {
      const p = itemProgress(item);
      const state = itemState(item);
      if (p.assigned === 0) expect(state).toBe("unassigned");
      else if (p.remaining > 0) expect(state).toBe("partial");
      else if (p.notReady > 0) expect(state).toBe("not_ready");
      else if (p.ready > 0) expect(state).toBe("ready");
      else expect(state).toBe("packed");
      expect(state === "packed").toBe(p.packed === p.required);
    }
  });

  it("group progress is never complete while anything is unassigned or unpacked", () => {
    for (let start = 0; start < items.length; start += 7) {
      const group = items.slice(start, start + 1 + (start % 5));
      const progress = groupProgress(group);
      const everyItemPacked = group.every(
        (item) => itemState(item) === "packed",
      );
      expect(progress.complete).toBe(everyItemPacked);
      expect(progress.packedShare === 1).toBe(everyItemPacked);
      if (progress.unassigned > 0 || progress.ready + progress.notReady > 0) {
        expect(progress.complete).toBe(false);
        expect(progress.packedShare).toBeLessThan(1);
      }
    }
  });

  it("filters: Unassigned = units left; Not packed = anything but Packed", () => {
    for (const item of items) {
      expect(matchesFilter(item, "all")).toBe(true);
      expect(matchesFilter(item, "unassigned")).toBe(
        itemProgress(item).remaining > 0,
      );
      expect(matchesFilter(item, "not_packed")).toBe(
        itemState(item) !== "packed",
      );
    }
  });
});

describe("the Not fully packed filter (owner examples, Checkpoint 3)", () => {
  const tent = (allocations: ReturnType<typeof share>[]) => ({
    quantityRequired: 4,
    allocations,
  });
  const notFullyPacked = (item: ItemLike) => matchesFilter(item, "not_packed");

  it("excludes an item only when every required unit is assigned and packed", () => {
    expect(notFullyPacked(tent([share("a", 4, "packed")]))).toBe(false);
    expect(
      notFullyPacked(tent([share("a", 2, "packed"), share("b", 2, "packed")])),
    ).toBe(false);
  });

  it("includes 3 of 4 packed, all assigned but Ready, some or no units assigned", () => {
    expect(
      notFullyPacked(tent([share("a", 3, "packed"), share("b", 1, "ready")])),
    ).toBe(true);
    expect(notFullyPacked(tent([share("a", 4, "ready")]))).toBe(true);
    expect(notFullyPacked(tent([share("a", 3, "packed")]))).toBe(true);
    expect(notFullyPacked(tent([]))).toBe(true);
  });

  it("All always shows everything; Unassigned needs at least one unassigned unit", () => {
    const packed = tent([share("a", 4, "packed")]);
    expect(matchesFilter(packed, "all")).toBe(true);
    expect(matchesFilter(packed, "unassigned")).toBe(false);
    expect(matchesFilter(tent([share("a", 3, "packed")]), "unassigned")).toBe(
      true,
    );
  });
});

describe("nextStatus", () => {
  it("cycles Not ready → Ready → Packed → Not ready", () => {
    expect(nextStatus("not_ready")).toBe("ready");
    expect(nextStatus("ready")).toBe("packed");
    expect(nextStatus("packed")).toBe("not_ready");
  });
});
