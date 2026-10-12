import { expect } from "@playwright/test";

import { mailpitUrl } from "./env";

export interface ReceivedEmail {
  subject: string;
  html: string;
  /** The first link in the message, HTML entities decoded. */
  link: string;
}

/** Waits for the newest email sent to `to` (local Auth emails are captured by Mailpit). */
export async function waitForEmail(
  to: string,
  { count = 1 }: { count?: number } = {},
): Promise<ReceivedEmail> {
  let messageId = "";
  await expect
    .poll(
      async () => {
        const response = await fetch(
          `${mailpitUrl()}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`,
        );
        const body = (await response.json()) as { messages: { ID: string }[] };
        messageId = body.messages[0]?.ID ?? "";
        return body.messages.length;
      },
      { timeout: 15_000, message: `waiting for email to ${to}` },
    )
    .toBeGreaterThanOrEqual(count);

  const message = (await (
    await fetch(`${mailpitUrl()}/api/v1/message/${messageId}`)
  ).json()) as {
    Subject: string;
    HTML: string;
  };
  const href = /href="([^"]+)"/.exec(message.HTML)?.[1] ?? "";
  return {
    subject: message.Subject,
    html: message.HTML,
    link: href.replaceAll("&amp;", "&"),
  };
}

/** Emails point at SITE_URL; tests open them on the test server's origin. */
export function onTestOrigin(link: string, baseURL: string): string {
  const url = new URL(link);
  return `${baseURL}${url.pathname}${url.search}`;
}
