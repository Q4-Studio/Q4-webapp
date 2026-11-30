import { useCallback, useEffect, useRef } from 'react';
import { TURNSTILE_SITE_KEY } from './forms';

/**
 * Widget Cloudflare Turnstile in modalità "interaction-only": quasi sempre resta
 * invisibile e produce il token da solo, mostra una casella solo se Cloudflare
 * vuole una verifica in più. Un widget per form, con la `action` dell'endpoint
 * (turnstile_action: "contact" / "support"). Il token è monouso: dopo ogni
 * invio, riuscito o no, si chiama reset().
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

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TOKEN_WAIT_MS = 15000;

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

export function useTurnstile(action: 'contact' | 'support', theme: 'light' | 'dark') {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const token = useRef<string | null>(null);
  const waiters = useRef<((value: string | null) => void)[]>([]);

  const setToken = useCallback((value: string | null) => {
    token.current = value;
    if (value) {
      waiters.current.forEach((resolve) => resolve(value));
      waiters.current = [];
    }
  }, []);

  useEffect(() => {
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
          callback: (value: string) => setToken(value),
          'expired-callback': () => setToken(null),
          'timeout-callback': () => setToken(null),
          'error-callback': () => {
            setToken(null);
            // Lasciamo a Turnstile il nuovo tentativo, senza mostrare l'errore in console come eccezione.
            return true;
          },
        });
      })
      .catch(() => {
        /* gestito in getToken: senza token il form mostra l'errore di verifica */
      });
    return () => {
      cancelled = true;
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
      token.current = null;
    };
  }, [action, theme, setToken]);

  /** Il token corrente, oppure aspetta che arrivi (al massimo 15 s). null = verifica non riuscita. */
  const getToken = useCallback((): Promise<string | null> => {
    if (token.current) return Promise.resolve(token.current);
    if (!TURNSTILE_SITE_KEY) return Promise.resolve(null);
    return new Promise((resolve) => {
      const done = (value: string | null) => {
        clearTimeout(timer);
        resolve(value);
      };
      const timer = setTimeout(() => {
        waiters.current = waiters.current.filter((w) => w !== done);
        resolve(null);
      }, TOKEN_WAIT_MS);
      waiters.current.push(done);
    });
  }, []);

  const reset = useCallback(() => {
    token.current = null;
    if (widgetId.current) window.turnstile?.reset(widgetId.current);
  }, []);

  return { containerRef, getToken, reset };
}
