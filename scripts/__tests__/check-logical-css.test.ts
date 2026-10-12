import { describe, expect, it } from "vitest";

import { findPhysicalUtilities } from "../check-logical-css.mjs";

const utilities = (source: string) =>
  findPhysicalUtilities(source).map((finding) => finding.utility);

describe("findPhysicalUtilities", () => {
  it.each([
    'className="ml-2"',
    'className="flex mr-4"',
    'className="md:pl-6"',
    'className="-left-1"',
    'className="text-right"',
    'className="ml-[3px]"',
    'className="hover:border-l-2"',
    "cn('rounded-tr-lg')",
  ])("flags %s", (source) => {
    expect(utilities(source)).toHaveLength(1);
  });

  it.each([
    'className="ms-2 me-4 ps-1 pe-1 start-0 end-0 text-start"',
    'className="border-s rounded-e-lg"',
    'className="slide-in-from-left-2 data-[side=left]:ms-1"',
    "const leftover = margin;",
    'className="ml-2" // logical-css-ignore',
  ])("allows %s", (source) => {
    expect(utilities(source)).toEqual([]);
  });

  it("suggests the logical alternative and reports the line", () => {
    expect(findPhysicalUtilities('a\nclassName="pr-3"')).toEqual([
      { line: 2, utility: "pr-3", suggestion: "pe" },
    ]);
  });
});
