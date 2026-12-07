// Link agli articoli del blog dalle pagine statiche del sito (servizi, casi
// studio). Gli articoli vivono su Supabase, ma queste pagine non lo leggono:
// titolo e slug sono copiati qui e usati sia dai componenti React sia dal
// mirror statico del prerender. Il prerender avvisa se uno slug non risulta
// pubblicato, così un articolo rinominato o ritirato non lascia un link morto.
//
// Perché esistono: a fine novembre 2026 GSC dava i cinque articoli come "URL
// sconosciuto a Google". L'unico percorso verso di loro era /blog; ora li
// raggiungono anche le pagine che Google già scansiona spesso.

export interface BlogLink {
  slug: string;
  title: string;
  desc: string;
}

export const blogHref = (slug: string) => `/blog/${slug}`;

export const blogLinks = {
  serverSidePmi: {
    slug: 'server-side-tagging-pmi',
    title: "Server-side tagging per PMI: cos'è e quanto costa",
    desc: 'Cosa cambia per una PMI e quanto costa davvero l’infrastruttura.',
  },
  clientVsServer: {
    slug: 'client-side-vs-server-side-tagging-differenza-roas',
    title: 'Client-side vs server-side tagging: la differenza che cambia il ROAS',
    desc: 'Come cambia la qualità del segnale che arriva alle campagne.',
  },
  consentMode: {
    slug: 'consent-mode-v2-adv-italia',
    title: 'Consent Mode v2: guida pratica per chi fa ADV in Italia',
    desc: 'Basic o Advanced, obblighi UE e come non perdere conversioni.',
  },
  conversionsApi: {
    slug: 'conversions-api-meta-segnali-persi-browser',
    title: 'Conversions API Meta: come recuperare i segnali persi dai browser',
    desc: 'Cosa recupera la CAPI rispetto al solo Pixel e come attivarla.',
  },
  googleAdsGap: {
    slug: 'perche-google-ads-non-traccia-tutte-le-conversioni',
    title: 'Perché Google Ads e Meta non tracciano più tutte le conversioni',
    desc: 'Consenso, browser e iOS: da dove nascono i buchi nei dati.',
  },
  enhancedConversions: {
    slug: 'enhanced-conversions-google-ads',
    title: 'Enhanced Conversions su Google Ads: setup e primi risultati attesi',
    desc: 'Come si attivano le conversioni avanzate e cosa aspettarsi nelle prime settimane.',
  },
  quantoCostaAudit: {
    slug: 'quanto-costa-audit-tracciamento',
    title: 'Quanto costa un audit del tracciamento: prezzi 2026 e cosa deve includere',
    desc: 'Prezzi in Italia e all’estero, cosa deve controllare e cosa fa salire il costo.',
  },
} satisfies Record<string, BlogLink>;

/** "Approfondisci" di /tracciamento-server-side: gli articoli del cluster A e l'audit (F). */
export const trackingBlogLinks: BlogLink[] = [
  blogLinks.serverSidePmi,
  blogLinks.consentMode,
  blogLinks.conversionsApi,
  blogLinks.enhancedConversions,
  blogLinks.quantoCostaAudit,
];

/** Titolo comune della sezione articoli nei casi studio (React, HTML statico, Markdown). */
export const furtherReadingHeading = 'Per approfondire';
