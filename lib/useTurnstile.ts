import { useCallback, useEffect, useRef } from 'react';
import { TURNSTILE_SITE_KEY } from './forms';

/**
 * Widget Cloudflare Turnstile in modalità "interaction-only": quasi sempre resta
 * invisibile e produce il token da solo, mostra una casella solo se Cloudflare
 * vuole una verifica in più. Un widget per form, con la `action` dell'endpoint
 * (turnstile_action: "contact" / "support"). Il token è monouso: dopo ogni
 * tentativo di invio si chiama reset().
 */

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/**
 * - `ok`: token pronto; `ageMs` è da quanto è stato emesso (orologio monotono).
 * - `interactive`: Cloudflare chiede una verifica visibile che l'utente non ha
 *   ancora completato; il form resta com'è e l'utente reinvia dopo averla fatta.
 * - `unavailable`: script non caricato o nessun token entro il tempo massimo.
 * - `unmounted`: il form non c'è più, il chiamante non deve fare altro.
 */
export type TurnstileTokenResult =
  | { status: 'ok'; token: string; ageMs: number }
  | { status: 'interactive' | 'unavailable' | 'unmounted' };

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** Attesa massima del token invisibile; con la verifica visibile si aspetta di più. */
const TOKEN_WAIT_MS = 15000;
const INTERACTIVE_WAIT_MS = 120000;

let scriptPromise: Promise<TurnstileApi> | null = null;

/** Carica lo script una sola volta e solo sulle pagine che hanno un form. */
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_SRC;
      script.async = true;
      script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile non disponibile')));
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error('caricamento di Turnstile fallito'));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

type Waiter = (result: TurnstileTokenResult) => void;

export function useTurnstile(action: 'contact' | 'support', theme: 'light' | 'dark') {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const token = useRef<{ value: string; issuedAt: number } | null>(null);
  const interactive = useRef(false);
  const mounted = useRef(true);
  const waiters = useRef<Waiter[]>([]);

  const flush = useCallback((result: TurnstileTokenResult) => {
    const pending = waiters.current;
    waiters.current = [];
    pending.forEach((resolve) => resolve(result));
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (!TURNSTILE_SITE_KEY) return;
    let cancelled = false;
    loadTurnstile()
      .then((api) => {
        if (cancelled || !containerRef.current || widgetId.current) return;
        widgetId.current = api.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action,
          theme,
          language: 'it',
          appearance: 'interaction-only',
          size: 'flexible',
          callback: (value: string) => {
            interactive.current = false;
            token.current = { value, issuedAt: performance.now() };
            flush({ status: 'ok', token: value, ageMs: 0 });
          },
          'before-interactive-callback': () => {
            interactive.current = true;
          },
          'after-interactive-callback': () => {
            interactive.current = false;
          },
          'expired-callback': () => {
            token.current = null;
          },
          'timeout-callback': () => {
            token.current = null;
          },
          'error-callback': () => {
            token.current = null;
            // Lasciamo a Turnstile il nuovo tentativo, senza eccezione in console.
            return true;
          },
        });
      })
      .catch(() => flush({ status: 'unavailable' }));
    return () => {
      cancelled = true;
      mounted.current = false;
      flush({ status: 'unmounted' });
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
      token.current = null;
      interactive.current = false;
    };
  }, [action, theme, flush]);

  /**
   * Il token corrente, oppure aspetta che arrivi: fino a 15 s se il widget è
   * invisibile, fino a 2 minuti mentre l'utente completa la verifica visibile.
   */
  const getToken = useCallback((): Promise<TurnstileTokenResult> => {
    if (!mounted.current) return Promise.resolve({ status: 'unmounted' });
    if (token.current) {
      return Promise.resolve({ status: 'ok', token: token.current.value, ageMs: performance.now() - token.current.issuedAt });
    }
    if (!TURNSTILE_SITE_KEY) return Promise.resolve({ status: 'unavailable' });
    return new Promise((resolve) => {
      const started = performance.now();
      let timer: ReturnType<typeof setTimeout>;
      const done: Waiter = (result) => {
        clearTimeout(timer);
        resolve(result);
      };
      const check = () => {
        const elapsed = performance.now() - started;
        const limit = interactive.current ? INTERACTIVE_WAIT_MS : TOKEN_WAIT_MS;
        if (elapsed < limit) {
          timer = setTimeout(check, Math.min(1000, limit - elapsed));
          return;
        }
        waiters.current = waiters.current.filter((w) => w !== done);
        resolve({ status: interactive.current ? 'interactive' : 'unavailable' });
      };
      waiters.current.push(done);
      timer = setTimeout(check, 1000);
    });
  }, []);

  const reset = useCallback(() => {
    token.current = null;
    if (widgetId.current) window.turnstile?.reset(widgetId.current);
  }, []);

  return { containerRef, getToken, reset };
}
