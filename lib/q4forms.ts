// Copia di examples/q4forms.ts da github.com/skebby11/form-webhooks (commit 6871057).
// Non modificare qui: aggiorna il file nel repo form-webhooks e ricopialo.

/**
 * q4forms - dependency-free client helper for the q4-forms Worker.
 *
 * Works in browsers (ES2020) and does not crash when imported in a non-DOM
 * environment: window/document/location are only touched inside functions.
 *
 * Storage: `sessionStorage` always holds the current-session last touch, regardless of `consent`
 * (it is session-scoped and needed to carry UTMs from the landing page to the contact page).
 * The first touch in `localStorage` is only read/written when `consent: true`.
 * URLs stored or sent (`page_url`, `landing_page`) are sanitised: only utm_* and click-id query
 * parameters are kept, the hash is dropped (see `sanitizeUrl`).
 * `event_id` is generated once per client instance and reused by every `submit()` until a
 * successful response, so retries of the same lead are idempotent on the server.
 * A `network` error right after deploy usually means the site origin is missing from the
 * endpoint's `allowed_origins` (browsers hide CORS failures behind a generic fetch error).
 * IMPORTANT: run the helper (call `createClient()` or `getAttribution()`) on EVERY page / at the app root,
 * not only on the contact page. `createClient` persists the landing-page touch on construction; if it only
 * runs on the contact page, UTMs from the landing page are lost.
 * `examples/q4forms.js` is generated from this file: run `npm run build:helper` after every change.
 */

export interface Q4FormsConfig {
  /** Full URL, e.g. https://webhook.q4s.tech/v1/submit/frm_abcdefghijklmnop */
  endpoint: string;
  /** Default false. When true, the first touch is persisted in localStorage. */
  consent?: boolean;
  /** e.g. "G-XXXX", used to read the _ga_<ID> cookie. */
  gaMeasurementId?: string;
  fetch?: typeof fetch;
  now?: () => number;
}

export type Q4FormsError = "validation" | "rate_limited" | "captcha" | "origin" | "server" | "network" | "config";

export type Q4FormsResult = { ok: true; id: string } | { ok: false; error: Q4FormsError; fields?: Record<string, string> };

export interface Touch {
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_term: string | null;
  utm_content: string | null;
  gclid: string | null;
  fbclid: string | null;
  msclkid: string | null;
  ttclid: string | null;
  referrer: string | null;
  landing_page: string | null;
  ts: string | null;
}

export interface GaCookies {
  ga_client_id: string | null;
  ga_session_id: string | null;
  ga_session_number: string | null;
  gclid_cookie: string | null;
  fbc: string | null;
  fbp: string | null;
}

export interface Attribution {
  first: Touch | null;
  last: Touch;
  ga: GaCookies;
}

const ENDPOINT_RE = /^https?:\/\/.+\/v1\/submit\/frm_[a-z2-7]{16}$/;
const LAST_KEY = "q4f_last";
const FIRST_KEY = "q4f_first";
const TIMEOUT_MS = 15000;

const TOUCH_KEYS: (keyof Touch)[] = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "fbclid",
  "msclkid",
  "ttclid",
  "referrer",
  "landing_page",
  "ts",
];
const SIGNAL_KEYS: (keyof Touch)[] = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "fbclid",
  "msclkid",
  "ttclid",
];

const URL_PARAM_WHITELIST = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid", "msclkid", "ttclid"];

/** PURE. Keeps only whitelisted query parameters (utm_*, click ids) and drops the hash. Unparseable input returns "". */
export function sanitizeUrl(url: string): string {
  try {
    const u = new URL(url);
    const kept = new URLSearchParams();
    for (const [k, v] of u.searchParams) if (URL_PARAM_WHITELIST.includes(k)) kept.append(k, v);
    u.search = kept.toString();
    u.hash = "";
    return u.toString();
  } catch {
    return "";
  }
}

/** PURE. Same registrable-domain rule as the server: `www.` stripped, equal or one host is a subdomain of the other. */
export function sameSite(a: string, b: string): boolean {
  const x = a.toLowerCase().replace(/^www\./, "");
  const y = b.toLowerCase().replace(/^www\./, "");
  return x === y || x.endsWith("." + y) || y.endsWith("." + x);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const g = (): any => globalThis as any;

const clean = (v: unknown): string | null => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s.length ? s.slice(0, 500) : null;
};

const decode = (s: string): string => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** PURE. Builds a Touch from a page URL and a referrer. */
export function parseAttributionFromUrl(url: string, referrer: string | null, now?: number): Touch {
  let params: URLSearchParams;
  try {
    params = new URL(url).searchParams;
  } catch {
    params = new URLSearchParams();
  }
  const p = (k: string) => clean(params.get(k));
  return {
    utm_source: p("utm_source"),
    utm_medium: p("utm_medium"),
    utm_campaign: p("utm_campaign"),
    utm_term: p("utm_term"),
    utm_content: p("utm_content"),
    gclid: p("gclid"),
    fbclid: p("fbclid"),
    msclkid: p("msclkid"),
    ttclid: p("ttclid"),
    referrer: clean(referrer),
    landing_page: clean(sanitizeUrl(url)),
    ts: new Date(now ?? Date.now()).toISOString(),
  };
}

function cookieMap(header: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k && !(k in out)) out[k] = decode(part.slice(i + 1).trim());
  }
  return out;
}

/** PURE. Extracts GA4 / Google Ads / Meta identifiers from a Cookie header string. */
export function parseGaCookies(cookieHeader: string, gaMeasurementId?: string): GaCookies {
  const c = cookieMap(cookieHeader || "");
  const res: GaCookies = {
    ga_client_id: null,
    ga_session_id: null,
    ga_session_number: null,
    gclid_cookie: null,
    fbc: clean(c["_fbc"]),
    fbp: clean(c["_fbp"]),
  };

  // _ga = GA1.1.<client_id>.<ts>; client id is the last two segments joined.
  const ga = c["_ga"];
  if (ga) {
    const seg = ga.split(".");
    if (seg.length >= 4) res.ga_client_id = clean(seg.slice(-2).join("."));
  }

  // _ga_<ID> = GS1.1.<session_id>.<session_number>... or GS2.1.s<id>$o<number>$...
  if (gaMeasurementId) {
    const c2 = c["_ga_" + gaMeasurementId.replace(/^G-/i, "")];
    if (c2) {
      const seg = c2.split(".");
      if (seg[0] === "GS2") {
        for (const tok of seg.slice(2).join(".").split("$")) {
          if (/^s\d+$/.test(tok)) res.ga_session_id = tok.slice(1);
          else if (/^o\d+$/.test(tok)) res.ga_session_number = tok.slice(1);
        }
      } else if (seg[0] === "GS1") {
        res.ga_session_id = clean(seg[2]);
        res.ga_session_number = clean(seg[3]);
      }
    }
  }

  // _gcl_aw = GCL.<ts>.<gclid>
  const gcl = c["_gcl_aw"];
  if (gcl) {
    const seg = gcl.split(".");
    if (seg[0] === "GCL" && seg.length >= 3) res.gclid_cookie = clean(seg.slice(2).join("."));
  }
  return res;
}

function hasSignal(t: Touch, ownHost: string | null): boolean {
  if (SIGNAL_KEYS.some((k) => t[k])) return true;
  if (!t.referrer) return false;
  try {
    const h = new URL(t.referrer).hostname;
    return ownHost ? !sameSite(h, ownHost) : true;
  } catch {
    return false;
  }
}

function readStore(kind: "sessionStorage" | "localStorage", key: string): Touch | null {
  try {
    const raw = g()[kind]?.getItem(key);
    if (!raw) return null;
    const o = JSON.parse(raw);
    return o && typeof o === "object" ? (o as Touch) : null;
  } catch {
    return null;
  }
}

function writeStore(kind: "sessionStorage" | "localStorage", key: string, t: Touch): void {
  try {
    g()[kind]?.setItem(key, JSON.stringify(t));
  } catch {
    /* storage unavailable: ignore */
  }
}

/**
 * Reads location, document.referrer, cookies and storage. Safe without a DOM:
 * returns an empty last touch and null cookies.
 */
export function getAttribution(opts: { consent?: boolean; gaMeasurementId?: string } = {}): Attribution {
  const G = g();
  const loc = G.location;
  const doc = G.document;
  const href: string | null = loc && typeof loc.href === "string" ? loc.href : null;
  const ownHost: string | null = loc && typeof loc.hostname === "string" ? loc.hostname.toLowerCase() : null;
  const empty = (): Touch => Object.fromEntries(TOUCH_KEYS.map((k) => [k, null])) as unknown as Touch;

  let last: Touch;
  if (href) {
    const current = parseAttributionFromUrl(href, doc ? doc.referrer || null : null);
    const stored = readStore("sessionStorage", LAST_KEY);
    if (hasSignal(current, ownHost) || !stored) {
      last = current;
      writeStore("sessionStorage", LAST_KEY, last);
    } else {
      last = stored;
    }
  } else {
    last = empty();
  }

  let first: Touch | null = null;
  if (opts.consent === true) {
    first = readStore("localStorage", FIRST_KEY);
    if (!first && href) {
      first = last;
      writeStore("localStorage", FIRST_KEY, first);
    }
  }

  let cookies = "";
  try {
    cookies = doc && typeof doc.cookie === "string" ? doc.cookie : "";
  } catch {
    cookies = "";
  }
  return { first, last, ga: parseGaCookies(cookies, opts.gaMeasurementId) };
}

/** Human-readable (Italian) label for a touch, for debugging UIs. Mirrors the server channel rules loosely. */
export function classifyTouchForDisplay(t: Touch): string {
  const medium = (t.utm_medium || "").toLowerCase();
  if (t.gclid || t.msclkid || ["cpc", "ppc", "paid", "paidsearch", "sem"].includes(medium)) return "ADV";
  if (t.fbclid || t.ttclid) return "ADV";
  if (["email", "newsletter"].includes(medium)) return "Email";
  if (t.referrer) return "Referral/Organico";
  if (t.utm_source) return t.utm_source;
  return "Diretto";
}

function newEventId(): string {
  const c = g().crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return "evt-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
}

/** Serialises the first touch for the `first_touch` field: no nulls, 200-char strings, at most 1900 chars (guaranteed:
 * keys are dropped in a fixed order until it fits; `ts` is always kept). */
function serializeFirstTouch(t: Touch): string {
  const o: Record<string, string> = {};
  for (const [k, v] of Object.entries(t)) {
    if (v === null || v === undefined) continue;
    const s = String(k === "landing_page" ? sanitizeUrl(String(v)) : v).slice(0, 200);
    if (s) o[k] = s;
  }
  let out = JSON.stringify(o);
  const dropOrder = ["referrer", "landing_page", "utm_content", "utm_term", "ttclid", "msclkid", "fbclid", "gclid", "utm_campaign", "utm_medium", "utm_source"];
  for (const k of dropOrder) {
    if (out.length <= 1900) break;
    delete o[k];
    out = JSON.stringify(o);
  }
  return out;
}

const isEmpty = (v: unknown) => v === undefined || v === null || v === "";

export function createClient(config: Q4FormsConfig): {
  submit(data: Record<string, unknown>, opts?: { turnstileToken?: string; openedAt?: number }): Promise<Q4FormsResult>;
  attribution(): Attribution;
  openedAt: number;
} {
  const valid = (c: Q4FormsConfig | undefined): boolean => !!c && typeof c.endpoint === "string" && ENDPOINT_RE.test(c.endpoint);
  if (!valid(config)) throw new Error("q4forms: endpoint non configurato");

  const now = config.now ?? (() => Date.now());
  const openedAt = now();
  let pendingEventId = newEventId(); // reused until a successful response, then rotated
  const attribution = () => getAttribution({ consent: config.consent === true, gaMeasurementId: config.gaMeasurementId });
  // Persist the landing-page touch on arrival, even when no form is on this page.
  try {
    attribution();
  } catch {
    /* ignore */
  }

  async function submit(
    data: Record<string, unknown>,
    opts: { turnstileToken?: string; openedAt?: number } = {},
  ): Promise<Q4FormsResult> {
    if (!valid(config)) return { ok: false, error: "config" };
    const src = data || {};

    let token = opts.turnstileToken || (typeof src["cf-turnstile-response"] === "string" ? (src["cf-turnstile-response"] as string) : "");
    if (!token) {
      try {
        const el = g().document?.querySelector?.('[name="cf-turnstile-response"]');
        if (el && typeof el.value === "string") token = el.value;
      } catch {
        /* no DOM */
      }
    }
    if (!token) return { ok: false, error: "captcha" };

    const attr = attribution();
    const loc = g().location;
    const tracking: Record<string, unknown> = {
      page_url: loc && typeof loc.href === "string" ? sanitizeUrl(loc.href) : null,
      landing_page: attr.last.landing_page ? sanitizeUrl(attr.last.landing_page) : null,
      referrer: attr.last.referrer,
      utm_source: attr.last.utm_source,
      utm_medium: attr.last.utm_medium,
      utm_campaign: attr.last.utm_campaign,
      utm_term: attr.last.utm_term,
      utm_content: attr.last.utm_content,
      gclid: attr.last.gclid,
      fbclid: attr.last.fbclid,
      msclkid: attr.last.msclkid,
      ttclid: attr.last.ttclid,
      gclid_cookie: attr.ga.gclid_cookie,
      fbc: attr.ga.fbc,
      fbp: attr.ga.fbp,
      ga_client_id: attr.ga.ga_client_id,
      ga_session_id: attr.ga.ga_session_id,
      ga_session_number: attr.ga.ga_session_number,
      first_touch: attr.first ? serializeFirstTouch(attr.first) : null,
    };

    const payload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(tracking)) if (!isEmpty(v)) payload[k] = v;
    // Site fields pass through untouched; an empty site value never erases a derived tracking value.
    for (const [k, v] of Object.entries(src)) {
      if (isEmpty(v) && k in payload) continue;
      payload[k] = v;
    }
    const usedClientEventId = isEmpty(payload.event_id);
    if (usedClientEventId) payload.event_id = pendingEventId;
    delete payload.turnstile_token;
    payload["cf-turnstile-response"] = token;
    // Derived tracking keys always win over site-provided values (which could carry raw URLs with PII).
    if (loc && typeof loc.href === "string") payload.page_url = sanitizeUrl(loc.href);
    if (!isEmpty(tracking.landing_page)) payload.landing_page = tracking.landing_page;
    else if (typeof payload.landing_page === "string") payload.landing_page = sanitizeUrl(payload.landing_page);
    payload._hp = "";
    payload._t = opts.openedAt ?? openedAt;

    const doFetch: typeof fetch = config.fetch ?? ((...a) => g().fetch(...a));
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null;
    const isAbort = (e: unknown) => (ctrl?.signal.aborted ?? false) || (e as { name?: string } | null)?.name === "AbortError";
    try {
      let res: Response;
      let body: unknown;
      try {
        // `credentials` is a browser option missing from the Workers RequestInit typings.
        const init: RequestInit & { credentials: "omit" } = {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(payload),
          credentials: "omit",
          signal: ctrl ? ctrl.signal : undefined,
        };
        res = await doFetch(config.endpoint, init);
      } catch {
        return { ok: false, error: "network" };
      }
      try {
        body = await res.json();
      } catch (e) {
        return { ok: false, error: isAbort(e) ? "network" : "server" };
      }
      const b = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
      if (b && res.ok && b.ok === true && typeof b.id === "string" && b.id.length > 0) {
        if (usedClientEventId) pendingEventId = newEventId();
        return { ok: true, id: b.id };
      }
      if (b && b.ok === false && typeof b.error === "string") {
        const known: Q4FormsError[] = ["validation", "rate_limited", "captcha", "origin", "server"];
        const error = (known as string[]).includes(b.error) ? (b.error as Q4FormsError) : "server";
        const f = b.fields;
        const plain =
          f !== null && typeof f === "object" && !Array.isArray(f) && Object.values(f as object).every((x) => typeof x === "string");
        return plain ? { ok: false, error, fields: f as Record<string, string> } : { ok: false, error };
      }
      return { ok: false, error: "server" };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return { submit, attribution, openedAt };
}
