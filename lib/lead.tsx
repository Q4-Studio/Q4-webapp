import React, { useRef } from 'react';

/**
 * Invio dei form al nostro endpoint /api/lead (vedi api/lead.ts), che valida e
 * inoltra al CRM. L'URL del webhook non è più nel bundle del browser.
 */

export const HONEYPOT_NAME = 'website';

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
    <label htmlFor={HONEYPOT_NAME}>Lascia vuoto questo campo</label>
    <input type="text" id={HONEYPOT_NAME} name={HONEYPOT_NAME} tabIndex={-1} autoComplete="off" defaultValue="" />
  </div>
);

export function submitLead(
  form: 'contact' | 'support',
  formElement: HTMLFormElement,
  startedAt: number,
  data: Record<string, string | undefined>,
): Promise<Response> {
  const honeypot = new FormData(formElement).get(HONEYPOT_NAME);
  return fetch('/api/lead', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...data,
      form,
      [HONEYPOT_NAME]: typeof honeypot === 'string' ? honeypot : '',
      elapsed_ms: Date.now() - startedAt,
    }),
  });
}
