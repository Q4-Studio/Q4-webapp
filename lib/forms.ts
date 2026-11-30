import { createClient, type Q4FormsResult } from './q4forms';

/**
 * Form del sito → backend q4-forms (github.com/skebby11/form-webhooks), che
 * verifica Turnstile, origine, limite di invii, honeypot e campi, salva il lead
 * e manda l'email di notifica. Il browser non conosce più nessun webhook.
 *
 * Gli id degli endpoint e la site key Turnstile sono pubblici per natura.
 * Il modulo è importato da App.tsx: createClient salva il touch della landing
 * page già al primo caricamento, anche se il form sta su un'altra pagina.
 */

const SUBMIT_BASE = 'https://webhook.q4s.tech/v1/submit/';

// Widget Turnstile per q4.studio e www.q4.studio. VITE_TURNSTILE_SITE_KEY la
// sostituisce solo per prove (es. la chiave di test 1x00000000000000000000AA).
export const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || '0x4AAAAAAGaAROSGbSudbfZD';

// Stream GA4 del sito: serve all'helper per leggere session id e numero dal cookie _ga_<ID>.
const GA_MEASUREMENT_ID = 'G-1CJ2SD465E';

/** Tempo minimo di compilazione dell'endpoint (min_fill_seconds), con margine per l'orologio del client. */
const MIN_FILL_MS = 4000;

function make(id: string) {
  return createClient({ endpoint: SUBMIT_BASE + id, gaMeasurementId: GA_MEASUREMENT_ID });
}

export const contactClient = make('frm_gvy2dh4mbajkmuxy');
export const supportClient = make('frm_74ximdomkwhhe7dp');

type Client = typeof contactClient;

/** Lunghezze massime degli input; devono coincidere con `max` dei campi negli endpoint. */
export const LEAD_LIMITS = {
  name: 100,
  email: 254,
  phone: 40,
  company: 150,
  message: 5000,
} as const;

/** event_id del lead: lo stesso va al backend e all'evento generate_lead del dataLayer. */
export function newEventId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Invia con il client indicato. Se il form è stato compilato in meno del tempo
 * minimo (autocompletamento), aspetta prima di inviare: il backend tratterebbe
 * l'invio come bot e lo scarterebbe rispondendo comunque "ok".
 */
export async function sendForm(
  client: Client,
  data: Record<string, unknown>,
  opts: { turnstileToken: string; openedAt: number },
): Promise<Q4FormsResult> {
  const wait = MIN_FILL_MS - (Date.now() - opts.openedAt);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  return client.submit(data, opts);
}

const FIELD_LABELS: Record<string, string> = {
  name: 'Nome e Cognome',
  email: 'Email',
  phone: 'Telefono',
  company: 'Azienda',
  subject: 'Tipo di problema',
  message: 'Messaggio',
};

const FIELD_ERRORS: Record<string, string> = {
  required: 'è obbligatorio',
  invalid: 'non è valido',
  too_long: 'è troppo lungo',
};

/** Messaggio in italiano per un invio non riuscito. `contact` è il recapito alternativo da mostrare. */
export function formErrorMessage(result: Extract<Q4FormsResult, { ok: false }>, contact: string): string {
  const fields = result.fields ?? {};
  if (result.error === 'validation') {
    if (fields._body === 'too_large') return 'Il messaggio è troppo lungo: accorcialo e riprova.';
    const named = Object.entries(fields).filter(([name]) => !name.startsWith('_'));
    if (named.length > 0) {
      return named
        .map(([name, code]) => `Il campo "${FIELD_LABELS[name] ?? name}" ${FIELD_ERRORS[code] ?? FIELD_ERRORS.invalid}.`)
        .join(' ');
    }
    return `Il modulo non è disponibile al momento. ${contact}`;
  }
  switch (result.error) {
    case 'rate_limited':
      return 'Troppi invii ravvicinati. Riprova tra qualche minuto.';
    case 'captcha':
      return 'Verifica di sicurezza non riuscita. Riprova.';
    case 'network':
      return 'Connessione assente o instabile. Controlla la rete e riprova.';
    case 'origin':
      return `Il modulo non è abilitato su questo indirizzo. ${contact}`;
    default:
      return `Servizio momentaneamente non disponibile. Riprova tra poco. ${contact}`;
  }
}

/** Gli errori che indicano una configurazione sbagliata, da segnalare a Sentry come errori veri. */
export function isConfigError(result: Extract<Q4FormsResult, { ok: false }>): boolean {
  return result.error === 'origin' || result.error === 'server' || result.error === 'config'
    || (result.error === 'validation' && Boolean(result.fields?._form));
}
