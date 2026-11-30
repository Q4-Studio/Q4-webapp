import React, { useRef } from 'react';

/**
 * Invio dei form al nostro endpoint /api/lead (vedi api/lead.ts), che valida e
 * inoltra al CRM. L'URL del webhook non è più nel bundle del browser.
 */

/**
 * Nome del campo trappola. Volutamente senza significato: nomi come "website"
 * o "url" vengono riempiti dall'autocompletamento del browser, e un utente vero
 * finirebbe scartato come bot.
 */
export const HONEYPOT_NAME = 'q4_hp_ref';

/** Tempo minimo di compilazione; deve coincidere con MIN_FILL_MS in api/lead.ts. */
const MIN_FILL_MS = 3000;

/** Lunghezze massime dei campi; devono coincidere con FIELDS in api/lead.ts. */
export const LEAD_LIMITS = {
  name: 100,
  email: 254,
  phone: 40,
  company: 150,
  subject: 100,
  message: 5000,
} as const;

const FIELD_LABELS: Record<string, string> = {
  name: 'Nome e Cognome',
  email: 'Email',
  phone: 'Telefono',
  company: 'Azienda',
  subject: 'Tipo di problema',
  message: 'Messaggio',
};

export type LeadResult =
  | { status: 'sent' }
  /** Nessun webhook configurato (solo in locale): invio simulato. */
  | { status: 'demo' }
  /** Scartato dal filtro anti-bot: nel CRM non arriva nulla. */
  | { status: 'filtered'; reason: string }
  /** Campo rifiutato dal server: `message` è già pronto da mostrare. */
  | { status: 'invalid'; field: string; message: string }
  | { status: 'error'; httpStatus: number };

/** Istante di apertura del form: il server scarta invii troppo rapidi per un umano. */
export function useFormStartedAt() {
  return useRef(Date.now());
}

/**
 * Campo trappola: invisibile e fuori dal tab order, quindi un utente non lo
 * compila mai; i bot che riempiono ogni input sì.
 */
export const HoneypotField: React.FC = () => (
  <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', top: 'auto', width: 1, height: 1, overflow: 'hidden' }}>
    <label htmlFor={HONEYPOT_NAME}>Non compilare</label>
    <input type="text" id={HONEYPOT_NAME} name={HONEYPOT_NAME} tabIndex={-1} autoComplete="off" defaultValue="" />
  </div>
);

/** Le eccezioni di rete risalgono al chiamante, che le tratta come prima. */
export async function submitLead(
  form: 'contact' | 'support',
  formElement: HTMLFormElement,
  startedAt: number,
  data: Record<string, string | undefined>,
): Promise<LeadResult> {
  const honeypot = new FormData(formElement).get(HONEYPOT_NAME);

  // Chi compila con l'autocompletamento può inviare in meno di 3 secondi: invece
  // di farlo scartare dal server aspettiamo il minimo qui.
  const wait = MIN_FILL_MS + 250 - (Date.now() - startedAt);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));

  const response = await fetch('/api/lead', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...data,
      form,
      [HONEYPOT_NAME]: typeof honeypot === 'string' ? honeypot : '',
      elapsed_ms: Date.now() - startedAt,
    }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    mode?: string;
    filtered?: string;
    field?: string;
    error?: string;
  };

  if (response.ok) {
    if (body.filtered) return { status: 'filtered', reason: body.filtered };
    return body.mode === 'demo' ? { status: 'demo' } : { status: 'sent' };
  }
  if (response.status === 422 && body.field) {
    const label = FIELD_LABELS[body.field] ?? body.field;
    const message = body.error === 'missing_field'
      ? `Il campo "${label}" è obbligatorio.`
      : `Controlla il campo "${label}": il valore non è valido o è troppo lungo.`;
    return { status: 'invalid', field: body.field, message };
  }
  return { status: 'error', httpStatus: response.status };
}
