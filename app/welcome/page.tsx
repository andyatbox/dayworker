/* eslint-disable @next/next/no-img-element */
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { copy, type Lang } from "@/lib/copy";
import { config } from "@/lib/config";
import { one, q, pgArray } from "@/lib/db";
import { advanceStage, attribution, recordEvent, stopSequences } from "@/lib/track";
import { shortBusiness, token as newToken } from "@/lib/util";

export const dynamic = "force-dynamic";
export const metadata = { title: "You're invited — Dayworker", robots: { index: false, follow: false } };

const UI = {
  en: {
    signup: "Sign up now",
    app: "Get the app",
    doneTitle: "Already signed up?",
    doneBody: "Confirm here so we can lock in your Founding Member offer and stop the reminder emails.",
    confirm: "I've signed up",
    thanks: "Thank you. You're all set, and we won't email you again about this.",
    stop: "Unsubscribe",
  },
  es: {
    signup: "Regístrese ahora",
    app: "Descargar la app",
    doneTitle: "¿Ya se registró?",
    doneBody: "Confírmelo aquí para asegurar su oferta de Miembro Fundador y detener los correos de recordatorio.",
    confirm: "Ya me registré",
    thanks: "Gracias. Todo listo, y no le escribiremos más sobre esto.",
    stop: "Cancelar suscripción",
  },
} as const;

/**
 * The personal invitation, shown to someone who has just clicked the link in
 * their email (/i/<token> logged the click and left a signed cookie). It names
 * them, states the offer, and sends them on to sign up at dayworker.co or to
 * the app store. Anyone arriving without that cookie is sent to dayworker.co.
 */
export default async function Welcome({ searchParams }: { searchParams: Promise<{ lang?: string; done?: string }> }) {
  const sp = await searchParams;
  const att = await attribution();
  if (!att.contactId) redirect(config.webUrl);

  const c = await one<{ first_name: string | null; business_name: string | null; email: string; lang: string; stage: string; tags: string[]; zip: string | null; last_name: string | null }>(
    `select first_name, last_name, business_name, email, lang, stage, tags, zip from contacts where id = $1`,
    [att.contactId],
  );
  if (!c) redirect(config.webUrl);

  const lang: Lang = (sp.lang ?? c.lang) === "es" ? "es" : "en";
  const t = copy[lang];
  const ui = UI[lang];
  const first = c.first_name?.split(/\s+/)[0] ?? "";
  const business = shortBusiness(c.business_name);
  const joined = !c.tags?.includes("test") && ["registered", "app", "member"].includes(c.stage);

  // A person opening it counts as a landing; link scanners never reach here
  // with a stored cookie, and a refresh of the page isn't counted twice.
  if (!sp.done) {
    const ua = (await headers()).get("user-agent") ?? "";
    if (ua && !/bot|crawl|spider|preview|scan|headless/i.test(ua)) {
      const seen = await one(`select 1 from events where type = 'page_view' and send_id = $1 limit 1`, [att.sendId]);
      if (!seen) await recordEvent("page_view", att, { path: "/welcome" }).catch(() => {});
    }
  }

  async function confirm() {
    "use server";
    const a = await attribution();
    if (!a.contactId) return;
    const me = await one<{ first_name: string | null; last_name: string | null; email: string; business_name: string | null; zip: string | null; lang: string }>(
      `select first_name, last_name, email, business_name, zip, lang from contacts where id = $1`,
      [a.contactId],
    );
    if (!me) return;
    const have = await one(`select 1 from registrations where email = $1`, [me.email]);
    if (!have) {
      await q(
        `insert into registrations (contact_id, campaign_id, send_id, visitor_id, role, name, business_name, email, zip, lang, ref_code, status)
         values ($1,$2,$3,$4,'contractor',$5,$6,$7,$8,$9,$10,'confirmed')`,
        [
          a.contactId, a.campaignId, a.sendId, a.visitorId,
          [me.first_name, me.last_name].filter(Boolean).join(" ") || me.email, me.business_name, me.email,
          me.zip ?? "", me.lang === "es" ? "es" : "en", newToken(5),
        ],
      );
    }
    await advanceStage(a.contactId, "registered");
    await stopSequences(a.contactId, "registered");
    await recordEvent("register", a, { meta: { via: "self_confirmed" } });
    redirect("/welcome?done=1");
  }

  const btn =
    "block w-full whitespace-nowrap border-[3px] border-black px-4 py-4 text-center text-sm font-extrabold uppercase tracking-[0.14em] transition-colors duration-100";

  return (
    <main className="brand flex min-h-[100svh] items-center justify-center bg-yellow p-4 md:p-8" lang={lang}>
      <div className="w-full max-w-[560px] border-[3px] border-black bg-white">
        <div className="border-b-[3px] border-black bg-yellow px-5 py-3 md:px-8">
          <img src="/logos/DW-Black-Logotype.svg" alt="Dayworker" className="h-6 w-auto" />
        </div>
        <div className="flex flex-col gap-5 px-5 py-6 md:gap-6 md:px-8 md:py-10">
          {sp.done || joined ? (
            <>
              <h1 className="display text-[clamp(2.4rem,7vw,3.8rem)]">{t.invite.title(first)}</h1>
              <p className="text-base leading-relaxed md:text-xl">{ui.thanks}</p>
            </>
          ) : (
            <>
              <p className="text-xs font-extrabold uppercase tracking-[0.3em]">
                <span className="bg-black px-2 py-1 text-white">{t.invite.eyebrow}</span>
              </p>
              <h1 className="display text-[clamp(2.4rem,7vw,3.8rem)]">{t.invite.title(first)}</h1>
              <p className="text-base leading-relaxed md:text-xl">{t.invite.body(business)}</p>
              <p className="border-l-[6px] border-black bg-yellow px-4 py-3 text-sm font-extrabold leading-relaxed md:text-base">
                {t.invite.offer}
              </p>
              <div className="flex flex-col gap-3">
                <a href={`/go/signup?from=invite&lang=${lang}`} className={`${btn} bg-black text-yellow hover:bg-yellow hover:text-black`}>
                  {ui.signup}
                </a>
                <a href="/app?from=invite" className={`${btn} bg-white hover:bg-yellow`}>
                  {ui.app}
                </a>
              </div>
              <form action={confirm} className="border-t-[3px] border-black pt-5">
                <p className="text-sm font-extrabold uppercase tracking-[0.1em]">{ui.doneTitle}</p>
                <p className="mt-2 text-sm leading-relaxed">{ui.doneBody}</p>
                <button className="mt-3 text-sm font-semibold underline underline-offset-4 hover:bg-yellow">{ui.confirm}</button>
              </form>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
