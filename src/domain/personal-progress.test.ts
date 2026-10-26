import { describe, expect, it } from "vitest";

import { ALLOCATION_STATUSES } from "./group-progress";
import {
  nextPersonalStatus,
  PERSONAL_STATUSES,
  type PersonalStatus,
  personalProgress,
} from "./personal-progress";

const items = (...statuses: PersonalStatus[]) =>
  statuses.map((status) => ({ status }));

describe("personal statuses (D53)", () => {
  it("are the group values, so the pills and words match M5", () => {
    expect(PERSONAL_STATUSES).toEqual(ALLOCATION_STATUSES);
  });

  it("cycle Not ready → Ready → Packed → Not ready", () => {
    expect(nextPersonalStatus("not_ready")).toBe("ready");
    expect(nextPersonalStatus("ready")).toBe("packed");
    expect(nextPersonalStatus("packed")).toBe("not_ready");
  });
});

describe("personalProgress", () => {
  it("counts items, not units", () => {
    expect(personalProgress(items("packed", "ready", "not_ready"))).toEqual({
      total: 3,
      notReady: 1,
      ready: 1,
      packed: 1,
      complete: false,
    });
  });

  it("is complete only when there is something and all of it is packed", () => {
    expect(personalProgress(items("packed", "packed")).complete).toBe(true);
    expect(personalProgress(items("packed", "ready")).complete).toBe(false);
    expect(personalProgress([])).toEqual({
      total: 0,
      notReady: 0,
      ready: 0,
      packed: 0,
      complete: false,
    });
  });
});
