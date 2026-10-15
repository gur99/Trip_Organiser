/** Translation keys under `membership.errors`. */
export type MembershipErrorKey =
  | "unexpected"
  | "notFound"
  | "notOwner"
  | "deletionInProgress"
  | "inviteLimit"
  | "inviteNotFound"
  | "memberNotFound"
  | "ownerMustTransfer";

/** Error codes raised by the membership RPCs (see the M3 migration). */
const CODES: Record<string, MembershipErrorKey> = {
  trip_not_found: "notFound",
  not_owner: "notOwner",
  trip_deletion_in_progress: "deletionInProgress",
  invite_limit_reached: "inviteLimit",
  invite_not_found: "inviteNotFound",
  member_not_found: "memberNotFound",
  cannot_remove_self: "unexpected",
  owner_must_transfer: "ownerMustTransfer",
};

interface DatabaseError {
  code?: string;
  message?: string;
}

/** Maps a membership RPC error to a message key. Raw database text is never shown. */
export function membershipErrorKey(error: DatabaseError): MembershipErrorKey {
  const message = error.message ?? "";
  return Object.hasOwn(CODES, message) ? CODES[message] : "unexpected";
}

/**
 * What the /invite page shows for an accept_invite status (joined, already_member,
 * invalid, trip_full or rate_limited; see the migration). Every failure except the rate limit
 * gets the same generic message (D9, D42), including a full trip.
 */
export function acceptOutcome(
  status: string,
): "joined" | "rateLimited" | "invalid" {
  if (status === "joined" || status === "already_member") return "joined";
  if (status === "rate_limited") return "rateLimited";
  return "invalid";
}
