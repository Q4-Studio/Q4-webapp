// Keywords dello schema BlogPosting, una lista per articolo. Prima erano fisse
// per tutti ("automazioni ai", "agenti ai" anche negli articoli sul
// tracciamento): ora descrivono l'articolo. Gli articoli non elencati qui
// ricevono solo la categoria. Google non le usa per il ranking, ma finiscono
// nei dati strutturati letti da altri motori e assistenti.

export const blogKeywords: Record<string, string[]> = {
  'algoritmo-andromeda-meta-creativita-leva-competitiva': ['meta andromeda', 'creatività meta ads', 'meta advertising'],
  'server-side-tagging-pmi': ['server-side tagging', 'tracciamento server-side', 'costi server-side tagging', 'pmi'],
  'perche-google-ads-non-traccia-tutte-le-conversioni': ['conversioni google ads', 'conversioni meta', 'tracciamento conversioni', 'consenso cookie'],
  'client-side-vs-server-side-tagging-differenza-roas': ['client-side tagging', 'server-side tagging', 'roas', 'tracciamento conversioni'],
  'consent-mode-v2-adv-italia': ['consent mode v2', 'google consent mode', 'gdpr', 'tracciamento conversioni'],
  'conversions-api-meta-segnali-persi-browser': ['conversions api', 'meta capi', 'meta pixel', 'tracciamento server-side'],
  'enhanced-conversions-google-ads': ['enhanced conversions', 'conversioni avanzate', 'google ads', 'tracciamento conversioni'],
  'quanto-costa-audit-tracciamento': ['audit tracciamento', 'audit tracking', 'prezzo audit tracciamento', 'ga4', 'consent mode v2'],
};

export const keywordsForPost = (slug: string, category: string): string[] => {
  // Object.hasOwn: uno slug come "constructor" non deve leggere il prototipo.
  const own = (Object.hasOwn(blogKeywords, slug) ? blogKeywords[slug] : undefined) ?? [];
  const cat = category.toLowerCase();
  return own.includes(cat) ? own : [...own, cat];
};
