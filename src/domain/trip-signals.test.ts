import { describe, expect, it } from "vitest";

import { mergeSignal, signalChanges } from "./trip-signals";

const base = { detailsVersion: 3, membersVersion: 5 };

describe("signalChanges", () => {
  it("reports only the areas whose counter moved (targeted refetching)", () => {
    expect(signalChanges(base, { ...base, membersVersion: 6 })).toEqual({
      details: false,
      members: true,
    });
    expect(signalChanges(base, { ...base, detailsVersion: 4 })).toEqual({
      details: true,
      members: false,
    });
    expect(
      signalChanges(base, { detailsVersion: 4, membersVersion: 6 }),
    ).toEqual({ details: true, members: true });
  });

  it("reports nothing when nothing moved or there is no baseline yet", () => {
    expect(signalChanges(base, { ...base })).toEqual({
      details: false,
      members: false,
    });
    expect(signalChanges(undefined, base)).toEqual({
      details: false,
      members: false,
    });
  });
});

describe("mergeSignal", () => {
  it("never lets an older event undo a newer one", () => {
    expect(mergeSignal(base, { detailsVersion: 2, membersVersion: 7 })).toEqual(
      { detailsVersion: 3, membersVersion: 7 },
    );
  });

  it("takes the incoming signal when there is none yet", () => {
    expect(mergeSignal(null, base)).toEqual(base);
  });
});
