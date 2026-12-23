import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { one, q } from "@/lib/db";
import { importAppAccounts } from "@/lib/lists/csv";
import { normEmail } from "@/lib/util";

/**
 * The app tells us when an invited contractor signs up or posts a job.
 *
 *   POST /api/app-event
 *   Authorization: Bearer <APP_EVENT_SECRET>
 *   { "event": "signup" | "job_posted", "email": "...", "at": "2027-01-15T14:30:00Z" }
 *
 * Only the email, the event and the time. We act only on addresses we have
 * invited; anything else is accepted and ignored, and the answer never says
 * which is which. A signup runs the same matching as the app-user import
 * (the contact becomes a member, queued emails stop, and the account is
 * credited to the last campaign that emailed them first). A job post implies
 * a signup, so it runs that too, then records `job_posted` once per contact.
 */
export const dynamic = "force-dynamic";

function authorized(req: NextRequest) {
  const want = process.env.APP_EVENT_SECRET;
  if (!want) return false;
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let body: { event?: unknown; email?: unknown; at?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  const event = body.event === "signup" || body.event === "job_posted" ? body.event : null;
  const email = typeof body.email === "string" ? normEmail(body.email) : null;
  if (!event || !email) return NextResponse.json({ error: "need event (signup|job_posted) and email" }, { status: 400 });
  const at = typeof body.at === "string" && !Number.isNaN(Date.parse(body.at)) ? new Date(body.at).toISOString() : new Date().toISOString();

  await importAppAccounts([{ email, created_at: at, role: "contractor" }], (r, k) => r[k] ?? "", "app-ping");

  if (event === "job_posted") {
    const c = await one<{ id: number }>(`select id from contacts where email = $1`, [email]);
    if (c) {
      await q(
        `insert into events (type, contact_id, campaign_id, meta, created_at)
         select 'job_posted', $1, (select s.campaign_id from sends s where s.contact_id = $1 and s.sent_at is not null and s.sent_at <= $2::timestamptz order by s.sent_at desc limit 1), '{}'::jsonb, $2::timestamptz
         where not exists (select 1 from events e where e.type = 'job_posted' and e.contact_id = $1)`,
        [c.id, at],
      );
    }
  }
  return NextResponse.json({ ok: true });
}
