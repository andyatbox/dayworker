import { q, one } from "./db";
import { SENDABLE, whereFor, type Filter } from "./segments";
import type { Step } from "./mail/render";

/**
 * Queues step 1 for every sendable contact in the campaign's list, best fit
 * first. `limit` lets a pilot start small (e.g. 200) before the whole list.
 */
export async function enroll(campaignId: number, limit?: number) {
  const c = await one<{ filter: Filter | null }>(
    `select l.filter from campaigns c left join lists l on l.id = c.list_id where c.id = $1`,
    [campaignId],
  );
  if (!c?.filter) throw new Error("Pick a list for this campaign first.");
  const params: unknown[] = [campaignId];
  const where = whereFor(c.filter, params);
  params.push(limit ?? 1_000_000);
  const rows = await q<{ id: number }>(
    `insert into sends (campaign_id, contact_id, step, token, due_at)
     select $1, c.id, 0, substr(md5(random()::text || c.id::text || clock_timestamp()::text), 1, 16), now()
     from contacts c
     where ${where} and ${SENDABLE}
     order by c.fit_score desc, c.id
     limit $${params.length}
     on conflict do nothing
     returning id`,
    params,
  );
  return rows.length;
}

export async function sendableCount(filter: Filter) {
  const params: unknown[] = [];
  const where = whereFor(filter, params);
  const r = await one<{ total: number; sendable: number }>(
    `select count(*)::int as total, count(*) filter (where ${SENDABLE})::int as sendable from contacts c where ${where}`,
    params,
  );
  return r ?? { total: 0, sendable: 0 };
}

/**
 * Starter sequence for NYC contractors. The goal is a click to dayworker.co
 * (via their personal invite link), not a reply: two short plain-text emails
 * written like one person to another, then a designed one with big buttons.
 * Anyone who replies, signs up, taps the app link or unsubscribes drops out.
 *
 * The offer: posting jobs and messaging workers is free until March of 2027,
 * then a small monthly membership. Founding Members get 3 more free months
 * (through June); posting at least one job during the free period makes the
 * rest of 2027 free.
 */
export const STARTER_STEPS: Step[] = [
  {
    design: "plain",
    delay_days: 0,
    subject: "workers for {{business_name|your next job}}",
    body: `Hi {{first_name|there}},

I'm {{sender_first}} with Dayworker. Contractors post a job, skilled local workers apply, and you message them directly. No staffing agency, no hiring fees.

I'd like to invite {{business_name|you}} to join as a Founding Member. Posting jobs and messaging workers is free until March of 2027, and then it's a small monthly membership. Founding Members get 3 more months free, and if you post at least one job before March, the rest of 2027 is free.

Your invite (takes about a minute): {{invite_link}}`,
    subject_es: "trabajadores para {{business_name|su próximo trabajo}}",
    body_es: `Hola {{first_name}},

Soy {{sender_first}} de Dayworker. Los contratistas publican un trabajo, trabajadores calificados de la zona se postulan y usted les escribe directamente. Sin agencias, sin comisiones.

Quiero invitar a {{business_name|su empresa}} a unirse como Miembro Fundador. Publicar trabajos y escribir a trabajadores es gratis hasta marzo de 2027, y después es una membresía mensual pequeña. Los Miembros Fundadores reciben 3 meses gratis adicionales, y si publica al menos un trabajo antes de marzo, el resto de 2027 es gratis.

Su invitación (toma como un minuto): {{invite_link}}`,
  },
  {
    design: "plain",
    delay_days: 4,
    subject: "",
    body: `{{first_name|Hi}}, a quick reminder about your Founding Member invite for {{business_name|your company}}:

{{invite_link}}

Free to post jobs and message workers until March. Post one job before then and the rest of 2027 is free.`,
    subject_es: "",
    body_es: `{{first_name|Hola}}, un recordatorio de su invitación como Miembro Fundador para {{business_name|su empresa}}:

{{invite_link}}

Es gratis publicar trabajos y escribir a trabajadores hasta marzo. Publique un trabajo antes de esa fecha y el resto de 2027 es gratis.`,
  },
  {
    design: "branded",
    delay_days: 5,
    subject: "Your Dayworker Founding Member invite",
    body: `{{first_name|Hi}}, last note from me.

Starting in March of 2027, messaging workers on Dayworker is a small monthly membership. Founding Members who join before then get 3 more months free, and posting at least one job before March makes the rest of 2027 free.

[Claim my Founding Membership]({{invite_link}})

Rather do it from your phone?

[Get the app]({{app_link}})

If it's not a fit, no worries. I won't follow up again.`,
    subject_es: "Su invitación como Miembro Fundador de Dayworker",
    body_es: `{{first_name|Hola}}, esta es mi última nota.

A partir de marzo de 2027, escribir a trabajadores en Dayworker es una membresía mensual pequeña. Los Miembros Fundadores que se unan antes reciben 3 meses gratis adicionales, y publicar al menos un trabajo antes de marzo hace que el resto de 2027 sea gratis.

[Reclamar mi membresía fundadora]({{invite_link}})

¿Prefiere hacerlo desde el teléfono?

[Descargar la app]({{app_link}})

Si no le sirve, no hay problema. No le vuelvo a escribir.`,
  },
];

/**
 * One branded email (header image, buttons) for warmer sends and tests. A line
 * that is only [Label](link) becomes a button; the first is the main one.
 */
export const BRANDED_STEPS: Step[] = [
  {
    delay_days: 0,
    subject: "{{first_name|You}}, you're invited to Dayworker",
    body: `Hi {{first_name|there}},

I'm {{sender_first}} with Dayworker, the blue-collar pro network. Contractors use it to find skilled local workers and message them directly. No staffing agency, no hiring fees.

I'd like to personally invite {{business_name|you}} to join as a Founding Member. Posting jobs and messaging workers is free until March of 2027, then a small monthly membership. Founding Members receive 3 additional free months, and posting at least one job before March makes the rest of 2027 free.

[Accept invitation at dayworker.co]({{invite_link}})

Rather do it from your phone? Download the app and sign up there.

[Download the app]({{app_link}})`,
    subject_es: "{{first_name|Usted}}, está invitado a Dayworker",
    body_es: `Hola {{first_name}},

Soy {{sender_first}} de Dayworker, la red de profesionales de oficio. Los contratistas la usan para encontrar trabajadores calificados de su zona y escribirles directamente. Sin agencias, sin comisiones.

Quiero invitar personalmente a {{business_name|su empresa}} a unirse como Miembro Fundador. Publicar trabajos y escribir a trabajadores es gratis hasta marzo de 2027, y después es una membresía mensual pequeña. Los Miembros Fundadores reciben 3 meses gratis adicionales, y publicar al menos un trabajo antes de marzo hace que el resto de 2027 sea gratis.

[Aceptar invitación en dayworker.co]({{invite_link}})

¿Prefiere hacerlo desde el teléfono? Descargue la app y regístrese ahí.

[Descargar la app]({{app_link}})`,
  },
];
