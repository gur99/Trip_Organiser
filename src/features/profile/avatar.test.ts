import { describe, expect, it } from "vitest";

import { isOwnAvatarPath, newAvatarPath } from "./avatar";

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";

describe("avatar paths", () => {
  it("creates paths inside the user's own folder", () => {
    const path = newAvatarPath(ALICE);
    expect(path.startsWith(`${ALICE}/`)).toBe(true);
    expect(isOwnAvatarPath(path, ALICE)).toBe(true);
  });

  it.each([
    `${BOB}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp`,
    `${ALICE}/../${BOB}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp`,
    `${ALICE}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.svg`,
    `${ALICE}/nested/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp`,
    `${ALICE}/photo.webp`,
    "",
  ])("rejects %s", (path) => {
    expect(isOwnAvatarPath(path, ALICE)).toBe(false);
  });
});
