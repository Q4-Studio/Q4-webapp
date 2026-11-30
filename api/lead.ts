/**
 * POST /api/lead — riceve i form del sito (contatti e supporto app) e li
 * inoltra al webhook LeadConnector.
 *
 * Prima i form chiamavano il webhook direttamente dal browser, quindi l'URL
 * stava nel bundle pubblico e chiunque poteva creare lead finti nel CRM senza
 * passare dal sito (pen test 30/11/2026, F-02). Adesso l'URL vive solo nelle
 * variabili d'ambiente di Vercel e qui controlliamo, prima di inoltrare:
 *  - stessa origine (nessun POST da altri siti);
 *  - honeypot vuoto e tempo minimo di compilazione (bot più banali);
 *  - campi obbligatori, formato e lunghezze massime, caratteri di controllo.
 * Le richieste scartate dal filtro anti-bot ricevono 200 con `filtered`: il
 * browser non conta la conversione e mostra all'utente l'email di contatto,
 * così un eventuale falso positivo non si perde in silenzio.
 *
 * Variabili d'ambiente (solo server, senza prefisso VITE_):
 *  - CONTACT_WEBHOOK_URL  → form contatti (fallback: VITE_WEBHOOK_URL)
 *  - SUPPORT_WEBHOOK_URL  → form supporto app Q4 CRM (fallback: VITE_APP_SUPPORT_WEBHOOK_URL)
 */

const MAX_BODY_BYTES = 16 * 1024;
// Devono coincidere con MIN_FILL_MS, HONEYPOT_NAME e LEAD_LIMITS in lib/lead.tsx.
const MIN_FILL_MS = 3000;
const HONEYPOT_NAME = 'q4_hp_ref';
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@]{2,}$/;

type FormKind = 'contact' | 'support';

interface FieldRule {
  max: number;
  required?: boolean;
  multiline?: boolean;
  pattern?: RegExp;
}

const FIELDS: Record<FormKind, Record<string, FieldRule>> = {
  contact: {
    name: { max: 100, required: true },
    email: { max: 254, required: true, pattern: EMAIL_RE },
    phone: { max: 40, required: true },
    company: { max: 150, required: true },
    message: { max: 5000, multiline: true },
    subject: { max: 200 },
  },
  support: {
    name: { max: 100, required: true },
    email: { max: 254, required: true, pattern: EMAIL_RE },
    phone: { max: 40 },
    subject: { max: 100, required: true },
    message: { max: 5000, required: true, multiline: true },
  },
};

// Contesto di tracciamento accettato dal form contatti: solo queste chiavi,
// solo stringhe corte. Il resto del payload viene ignorato.
const CONTEXT_KEYS = [
  'event_id', 'page_url', 'ga_client_id', 'ga_session_id',
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'gclid', 'fbclid', 'landing_page', 'referrer',
] as const;
const CONTEXT_MAX = 2000;

const SOURCES: Record<FormKind, string> = {
  contact: 'Q4 Studio Website',
  support: 'Q4 CRM App - Support Page',
};

// URL storico del webhook di supporto, che prima stava nel bundle (quindi è già
// pubblico). Resta solo finché SUPPORT_WEBHOOK_URL non è impostata su Vercel con
// un webhook nuovo; dopo la rotazione questo URL va disattivato in LeadConnector
// e la riga si può togliere.
const LEGACY_SUPPORT_WEBHOOK_URL = 'https://services.leadconnectorhq.com/hooks/YoRWq5tyW2U6PsMmbr5e/webhook-trigger/124c9122-ea5c-4be6-bdbd-64927a29e776';

function webhookUrl(kind: FormKind): string | undefined {
  const env = process.env;
  return kind === 'contact'
    ? env.CONTACT_WEBHOOK_URL || env.VITE_WEBHOOK_URL
    : env.SUPPORT_WEBHOOK_URL || env.VITE_APP_SUPPORT_WEBHOOK_URL || (env.VERCEL ? LEGACY_SUPPORT_WEBHOOK_URL : undefined);
}

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** Toglie i caratteri di controllo (tranne a capo e tab nei campi multiriga). */
function clean(value: string, multiline: boolean): string {
  const stripped = multiline
    ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    : value.replace(/[\u0000-\u001F\u007F]/g, ' ');
  return stripped.trim();
}

/** Il browser manda sempre Origin su un POST: deve coincidere con l'host servito. */
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return json(403, { ok: false, error: 'forbidden' });
  if (!(request.headers.get('content-type') || '').includes('application/json')) {
    return json(415, { ok: false, error: 'unsupported_media_type' });
  }

  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return json(413, { ok: false, error: 'payload_too_large' });
  }
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_BODY_BYTES) return json(413, { ok: false, error: 'payload_too_large' });
  const raw = new TextDecoder().decode(bytes);

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    body = parsed as Record<string, unknown>;
  } catch {
    return json(400, { ok: false, error: 'invalid_json' });
  }

  const kind = body.form;
  if (kind !== 'contact' && kind !== 'support') return json(400, { ok: false, error: 'invalid_form' });

  // Anti-bot: honeypot compilato o invio più veloce di un umano → non inoltrato.
  const honeypotValue = body[HONEYPOT_NAME];
  const honeypot = typeof honeypotValue === 'string' ? honeypotValue.trim() : '';
  const elapsed = typeof body.elapsed_ms === 'number' ? body.elapsed_ms : 0;
  if (honeypot || elapsed < MIN_FILL_MS) {
    const reason = honeypot ? 'honeypot' : 'too_fast';
    console.warn(`[lead] scartato dal filtro anti-bot (form=${kind}, reason=${reason}, elapsed=${elapsed})`);
    return json(200, { ok: true, filtered: reason });
  }

  const fields: Record<string, string> = {};
  for (const [key, rule] of Object.entries(FIELDS[kind])) {
    const input = body[key];
    const value = typeof input === 'string' ? clean(input, Boolean(rule.multiline)) : '';
    if (!value) {
      if (rule.required) return json(422, { ok: false, error: 'missing_field', field: key });
      continue;
    }
    if (value.length > rule.max || (rule.pattern && !rule.pattern.test(value))) {
      return json(422, { ok: false, error: 'invalid_field', field: key });
    }
    fields[key] = value;
  }

  const context: Record<string, string> = {};
  if (kind === 'contact') {
    for (const key of CONTEXT_KEYS) {
      const input = body[key];
      if (typeof input === 'string' && input) context[key] = clean(input, false).slice(0, CONTEXT_MAX);
    }
  }

  const payload = {
    ...fields,
    timestamp: new Date().toISOString(),
    source: SOURCES[kind],
    ...context,
  };

  const url = webhookUrl(kind);
  if (!url) {
    // In locale senza webhook configurato il form simula l'invio, come prima.
    if (!process.env.VERCEL) {
      console.warn(`[lead] webhook non configurato (form=${kind}), invio simulato:`, payload);
      return json(200, { ok: true, mode: 'demo' });
    }
    console.error(`[lead] webhook non configurato per form=${kind}`);
    return json(500, { ok: false, error: 'not_configured' });
  }

  try {
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    if (!upstream.ok) {
      console.error(`[lead] webhook ha risposto ${upstream.status} (form=${kind})`);
      return json(502, { ok: false, error: 'upstream_error', status: upstream.status });
    }
    return json(200, { ok: true });
  } catch (error) {
    console.error(`[lead] webhook non raggiungibile (form=${kind})`, error);
    return json(502, { ok: false, error: 'upstream_unreachable' });
  }
}
