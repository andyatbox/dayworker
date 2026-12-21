import { NextResponse, type NextRequest } from "next/server";
import { config } from "@/lib/config";
import { attribution, recordEvent } from "@/lib/track";

/**
 * The invitation's "Sign up now" button: logs the tap against the person's
 * send, then forwards to the sign-up panel on the Dayworker web app. Nothing
 * personal goes in the address that's forwarded to; the sign-up there is
 * matched back later by the email they use.
 */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const att = await attribution();
  if (att.contactId || att.campaignCode) {
    await recordEvent("signup_click", att, { meta: { from: (req.nextUrl.searchParams.get("from") ?? "invite").slice(0, 30) } }).catch(() => {});
  }
  const es = req.nextUrl.searchParams.get("lang") === "es";
  const res = NextResponse.redirect(`${config.webUrl.replace(/\/$/, "")}/?signup${es ? "&lang=es" : ""}`, 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
