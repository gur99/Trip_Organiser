/** Avatar storage rules shared by the uploader (client) and server actions. */

export const AVATAR_BUCKET = "avatars";
export const AVATAR_SIZE = 256;
export const MAX_SOURCE_IMAGE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** `<user id>/<random uuid>.webp`: a fresh name per upload avoids stale caches. */
export function newAvatarPath(userId: string): string {
  return `${userId}/${crypto.randomUUID()}.webp`;
}

export function isOwnAvatarPath(path: string, userId: string): boolean {
  return new RegExp(`^${userId}/${UUID}\\.webp$`).test(path);
}
