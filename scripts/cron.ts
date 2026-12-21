/**
 * The campaign scheduler's jobs, run straight from GitHub Actions rather than
 * through the website: Netlify cuts web requests off after seconds, and a
 * send round or a list refresh takes longer.
 *
 *   npx tsx scripts/cron.ts tick   # read replies and bounces, then send the next messages
 *   npx tsx scripts/cron.ts sync   # refresh the NYC licence lists and verify new addresses
 *
 * Needs the same environment as the site (DATABASE_URL, APP_SECRET, SITE_URL,
 * SENDING, COMPANY_ADDRESS, the mailbox passwords): GitHub repo secrets.
 */
import { runTick } from "../lib/mail/tick";
import { checkInboxes } from "../lib/mail/inbox";
import { runSource } from "../lib/lists/run";

const job = process.argv[2];

async function main() {
  if (job === "tick") {
    // Replies first, so nobody gets a follow-up after answering.
    const inbox = await checkInboxes().catch((e) => ({ error: String(e) }));
    const send = await runTick();
    console.log(JSON.stringify({ inbox, send }));
  } else if (job === "sync") {
    const out: Record<string, unknown> = {};
    for (const key of ["nyc-dob", "nyc-dcwp", "verify"] as const) {
      out[key] = await runSource(key).catch((e) => ({ error: String(e) }));
    }
    console.log(JSON.stringify(out));
  } else {
    console.error("Usage: tsx scripts/cron.ts tick|sync");
    process.exit(2);
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
