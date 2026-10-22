import { describe, expect, it } from "vitest";

import { mergeSignal, signalChanges } from "./trip-signals";

const base = {
  detailsVersion: 3,
  membersVersion: 5,
  tasksVersion: 8,
  equipmentVersion: 2,
};
const none = { details: false, members: false, tasks: false, equipment: false };

describe("signalChanges", () => {
  it("reports only the areas whose counter moved (targeted refetching)", () => {
    expect(signalChanges(base, { ...base, membersVersion: 6 })).toEqual({
      ...none,
      members: true,
    });
    expect(signalChanges(base, { ...base, detailsVersion: 4 })).toEqual({
      ...none,
      details: true,
    });
    expect(signalChanges(base, { ...base, tasksVersion: 9 })).toEqual({
      ...none,
      tasks: true,
    });
    expect(signalChanges(base, { ...base, equipmentVersion: 3 })).toEqual({
      ...none,
      equipment: true,
    });
    expect(
      signalChanges(base, {
        detailsVersion: 4,
        membersVersion: 6,
        tasksVersion: 9,
        equipmentVersion: 3,
      }),
    ).toEqual({ details: true, members: true, tasks: true, equipment: true });
  });

  it("reports nothing when nothing moved or there is no baseline yet", () => {
    expect(signalChanges(base, { ...base })).toEqual(none);
    expect(signalChanges(undefined, base)).toEqual(none);
  });
});

describe("mergeSignal", () => {
  it("never lets an older event undo a newer one", () => {
    expect(
      mergeSignal(base, {
        detailsVersion: 2,
        membersVersion: 7,
        tasksVersion: 4,
        equipmentVersion: 6,
      }),
    ).toEqual({
      detailsVersion: 3,
      membersVersion: 7,
      tasksVersion: 8,
      equipmentVersion: 6,
    });
  });

  it("takes the incoming signal when there is none yet", () => {
    expect(mergeSignal(null, base)).toEqual(base);
  });
});
