import type { NextRequest } from "next/server";

import { inviteLinkResponse } from "@/features/membership/invite-cookie";

/**
 * An invitation link. The token leaves the URL at once: it moves into an httpOnly
 * cookie and the browser lands on the clean /invite page (see inviteLinkResponse).
 */
export async function GET(
  _request: NextRequest,
  context: RouteContext<"/invite/[token]">,
) {
  const { token } = await context.params;
  return inviteLinkResponse(token);
}
