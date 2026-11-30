# Q4 Studio - Architettura Web App

> **Documentazione tecnica** per sviluppatori e AI assistants
> Ultimo aggiornamento: 2025-01-05

---

## Indice
1. [Stack Tecnologico](#stack-tecnologico)
2. [Struttura del Progetto](#struttura-del-progetto)
3. [Scala Tipografica](#scala-tipografica)
4. [Componenti Principali](#componenti-principali)
5. [Sistema di Blog](#sistema-di-blog)
6. [Routing](#routing)
7. [Variabili d'Ambiente](#variabili-dambiente)
8. [Build e Deploy](#build-e-deploy)

---

## Scala Tipografica

> **Home chiara (2026-11).** La homepage (`components/home2/*`) segue un sistema
> proprio, scopato sotto `.home-light` in `index.css`: fondo bianco/carta,
> font Hanken Grotesk, titoli `.h-xl`/`.h-l`, bottoni `.btn-*`, card `.bc`.
> Spec: `docs/specs/homepage-light-restyle.md`. La scala qui sotto resta
> valida per tutte le altre pagine.

Scala unica per tutti i `font-size` del sito (solo dimensione: interlinea, tracking e
spaziature sono fuori scope e vengono gestiti separatamente). 7 gradini, rapporto ~1.15-1.35
tra gradini adiacenti, più aperto sui due gradini "display". Regola: nessun paragrafo sotto
16px su mobile, nessuna micro-etichetta sotto 11px.

| Gradino | Mobile | Desktop | Classe Tailwind / valore | Uso |
|---|---|---|---|---|
| **Display** | ~40px | ~80px | `text-[clamp(40px,6.5vw,80px)]` | Solo `<h1>` di pagina (Blog, BlogArticle, SeoDirectory, SeoLandingPage, AIAgents, Privacy, AppSupport). **Eccezione**: l'h1 dell'hero (`Hero2.tsx`) ha una propria variante già tarata e verificata, invariata: `clamp(44px,12.8vw,52px)` fino a 768px, `clamp(56px,7.5vw,108px)` sopra. |
| **H2 sezione** | 28px | 48px | `text-[clamp(28px,4.5vw,48px)]` | Tutti gli `<h2>` di sezione (Pipeline2, Agents2, Services2, HomeSeoContent, AIAgents, SeoLandingPage, Footer CTA, FinalCTA). Anche il paragrafo-manifesto di `Manifesto2.tsx` (eccezione documentata: è un `<p>` ma con peso visivo di un h2/claim). |
| **H3** | 24px | 30px | `text-2xl md:text-3xl` | Sotto-titoli di sezione, titoli di card, `<h3>` negli articoli blog. |
| **Body Large** | 18px | 20px | `text-lg md:text-xl` | Paragrafi lead/intro sotto h1/h2, sottotitolo hero. Copre anche gli `<h4>` reali (Cookie Banner, Privacy, Footer colonne), che a questa taglia già coincidevano. |
| **Body** | 16px | 16px | `text-base` | Paragrafi normali, form, bottoni, nav, liste. |
| **Small / kicker** | 14px | 14px | `text-sm` | Meta info secondarie, etichette "kicker" uppercase sopra i titoli (stesse dimensioni di un testo secondario: si distinguono per tracking/uppercase, non per size). |
| **Micro / etichette** | 11px | 11px | `text-[11px]` | Badge, pillole, contatori, tag piccolissimi. Non scende mai sotto gli 11px. |

**Eccezioni note** (documentate, non nella scala):
- `NotFound.tsx`: il numero "404" (`text-[200px] md:text-[280px]`) è un glifo decorativo, non un titolo editoriale: resta fuori scala.
- Testi ghost/decorativi `aria-hidden` (il "Q4" e "FUTURE-READY" in filigrana in `Hero2.tsx`/`HomeV2.tsx`) restano fuori scala: sono elementi grafici, non contenuto testuale.
- Preloader (`HomeV2.tsx`): fuori scope per richiesta esplicita del cliente.

---

## Interlinea e Letter-Spacing

Regola esplicita per gradino, applicata a tutti i componenti e ai template statici di
`scripts/prerender.ts` (che devono restare identici ai componenti React). Il `font-size`
non cambia: qui si interviene solo su `line-height` (`leading-*`) e `letter-spacing`
(`tracking-*`).

| Gradino | line-height | letter-spacing | Motivazione |
|---|---|---|---|
| Display (h1 pagina) | `leading-[1.1]` | `tracking-[-0.03em]` | Titolo compatto, i caratteri grandi hanno bisogno di meno spazio. |
| H2 sezione (+ claim Manifesto2) | `leading-[1.15]` | `tracking-[-0.02em]` | Compatto ma leggermente più aperto del display. |
| H3 (sottotitoli, card, h3 markdown blog) | `leading-[1.25]` | `tracking-[-0.01em]` | Via di mezzo: ancora un titolo, ma più vicino al corpo testo. |
| Body Large (18-20px) | `leading-relaxed`/`leading-[1.5]` (1.5-1.65) | neutro (nessuna classe) | Testo di lettura: deve restare comodo, non compatto. |
| Body (16px) | `leading-relaxed` (1.5-1.65) | neutro | Idem. |
| Small/kicker uppercase (14px e 11px) | invariata (di norma una riga) | **`tracking-[0.08em]`** (valore unico) | Prima 4 valori diversi (`0.25/0.3/0.35em`, `tracking-widest`, `tracking-wider`); un solo valore, scelto perché regge anche le etichette più strette a 375px. |
| Small/kicker non uppercase (meta info, timestamp, testo normale) | `leading-relaxed`/default | neutro | Non è un'etichetta maiuscola: nessun tracking positivo. |

**Eccezione al tracking unico** — badge partner "Server-Side Tagging"
(`components/home2/Services2.tsx`): a 375px anche a `tracking-[0]` il testo natural
è più largo della pillola disponibile (~253px vs ~277px). Per riportarlo su una riga
usa `tracking-[-0.08em]`, l'unico modo entro il perimetro "solo tracking" per farlo
rientrare. Documentato qui perché rompe la regola generale (tracking negativo su
un'etichetta maiuscola), ma è l'unica soluzione possibile senza toccare padding o
dimensione.

**Elementi esclusi dall'unificazione del tracking** (lasciati con i loro valori
originali, non sono etichette maiuscole ma letture numeriche/tecniche in stile
"console" — `tabular-nums`, orari, contatori step):
- `components/home2/LeadFlow.tsx`: l'etichetta del tempo di ogni riga (`.tm`, es. "Subito", "2 secondi", "7 giorni"), scritta in parole e senza tracking dedicato (sostituisce `Pipeline2.tsx` e i badge "T+0 s", componente rimosso).
- `components/home2/Agents2.tsx`: il nome dello scenario nel terminale mock (es. "q4-agent · preventivi", `tracking-[0.2em]`, minuscolo per estetica da riga di comando).

**Elementi con `leading-none` lasciati invariati** (etichette/numeri brevi e
compatti in badge, non testo di lettura): "Agente Q4" in `AIAgents.tsx`, il
contatore del preloader e il ghost text in `home2/HomeV2.tsx`/`home2/Hero2.tsx`,
il "404" di `NotFound.tsx`.

**`h1` dell'hero** (`components/home2/Hero2.tsx`): resta con la sua variante
verificata (`leading-[0.95]`, `tracking-tighter`), fuori da questa unificazione —
vedi nota sulla scala tipografica.

---

## Ritmo Verticale (Spaziature)

Scala di spaziatura verticale applicata a tutte le pagine (componenti React e template
statici di `scripts/prerender.ts`, che devono restare coerenti). Riguarda solo padding
verticale di sezione, margini tra blocchi e `gap` di griglia: font-size, line-height,
letter-spacing e larghezze massime dei contenuti non cambiano (vedi sezioni sopra).

| Gradino | Mobile | Desktop | Ruolo |
|---|---|---|---|
| **Apertura pagina (hero-like)** | `pt-36 pb-24` (144px / 96px) | `md:pt-44 md:pb-32` (176px / 128px) | Padding del blocco h1 + lead di apertura delle pagine secondarie: `AIAgents`, `SeoDirectory`, `SeoLandingPage`, `BlogArticle`, `Privacy`, `AppSupport`, `Blog`. Prima: valori tutti diversi (`pt-32/36/40`, `pb-20/24/28/32`) e **senza crescita da mobile a desktop** in nessuno dei sei file. Ora un solo gradino, con crescita su desktop. |
| **Sezione di contenuto bordata (`border-t`)** | `py-32` (128px) | `md:py-44` (176px) | Separazione tra blocchi tematici in pagine lunghe: le sei sotto-sezioni di `AIAgents.tsx` (cosa fa, integrazioni, metodo, ti riconosci, FAQ, CTA finale) usavano `py-28`/`py-32` fissi, senza crescita su desktop. Allineate al gradino già corretto di `home2/Agents2.tsx` e `home2/Services2.tsx` (che restano invariati: erano già a norma). |
| **Kicker → titolo (h1/h2)** | `mb-5` (20px) | invariato | Distanza tra l'etichetta uppercase sopra il titolo e il titolo stesso. Prima disomogenea: `mb-4`/`mb-5`/`mb-6`/`mb-7` a seconda del file (`HomeSeoContent`, `ContactForm`, `AppSupport`, `SeoDirectory`, `Blog`, `AIAgents`). Un solo valore, invariante per breakpoint (etichetta piccola e statica). |
| **Titolo (h1/h2) → paragrafo/lead** | `mb-6` (24px) | invariato | Distanza tra il titolo di pagina/sezione e il paragrafo o blocco che segue. Prima disomogenea: `mb-4`/`mb-5`/`mb-6`/`mb-8` (`HomeSeoContent`, `Pipeline2`, `AIAgents` h1). Un solo valore. |
| **Gap tra card in griglia (peso analogo)** | `gap-5` (20px) | `md:gap-8` dove già presente | Gap delle griglie di card informative a 3 colonne (`HomeSeoContent`, confrontata con `SeoLandingPage`): la prima usava `gap-4` (16px), più stretta delle griglie equivalenti altrove. Portata a `gap-5`. |
| **Titolo di card (h3) → testo** | `mb-4` (16px) | invariato | Distanza tra il titolo di una card/blocco e il testo sottostante. Prima disomogenea: `mb-3`/`mb-4` (`HomeSeoContent`, `SeoLandingPage`, `AIAgents` metodo). Un solo valore. |

**Sezioni già corrette, lasciate invariate** (generose e già scalate mobile→desktop,
non gonfiate ulteriormente per non allungare la pagina senza motivo):
`Manifesto2` (`py-40 md:py-56`), `home2/Agents2.tsx` e `home2/Services2.tsx`
(`py-32 md:py-44`, presi a modello per il gradino "sezione di contenuto" sopra),
`FinalCTA` + `ContactForm` in home (il gap ravvicinato tra i due è voluto: sono
pensati come un unico flusso, "il form segue subito sotto" la CTA, non due
sezioni separate).

**Casi risolti con intervento di layout, non di spaziatura** (vedi anche sezioni
sopra): le etichette delle statistiche e il badge partner in
`components/home2/Services2.tsx` — dettagli nel changelog del componente.

---

## Stack Tecnologico

### Frontend
- **Framework**: React 18 + TypeScript
- **Build Tool**: Vite
- **Styling**: Tailwind CSS
- **Animazioni**: GSAP + ScrollTrigger
- **Icons**: Lucide React
- **Backend**: Supabase (PostgreSQL + API REST)

### Dipendenze Principali
```json
{
  "react": "^18.3.1",
  "typescript": "^5.6.2",
  "vite": "^6.4.1",
  "tailwindcss": "^3.4.1",
  "gsap": "^3.12.7",
  "lucide-react": "^0.469.0",
  "@supabase/supabase-js": "^2.x"
}
```

---

## Struttura del Progetto

```
D:\-- MAIN\- Progetti\Q4\Web Q4\
├── components/              # Componenti React
│   ├── home2/              # Homepage ufficiale (Hero2, Manifesto2, Pipeline2, Agents2, Services2)
│   ├── HomeSeoContent.tsx  # Contenuto SEO/FAQ della home
│   ├── Marquee.tsx         # Marquee animato
│   ├── ContactForm.tsx     # Form contatti (GoHighLevel webhook)
│   ├── Footer.tsx          # Footer con social links
│   ├── CustomCursor.tsx    # Cursore personalizzato
│   ├── Blog.tsx            # Lista articoli blog
│   ├── BlogArticle.tsx     # Singolo articolo
│   ├── NotFound.tsx        # Pagina 404
│   └── MagneticButton.tsx  # Button con effetto magnetico
│
├── lib/
│   └── supabase.ts         # Client Supabase + API helpers
│
├── types/
│   ├── blog.ts             # TypeScript types per blog
│   └── types.ts            # Altri types globali
│
├── public/
│   ├── logo.png            # Logo Q4 Studio
│   └── team/               # Foto team members
│       ├── nicolo.jpg
│       ├── sebastiano.jpg
│       └── lorenzo.jpg
│
├── App.tsx                 # Main app con routing
├── index.tsx               # Entry point
├── index.css               # Global styles + Tailwind
├── vite.config.ts          # Vite configuration
├── tailwind.config.js      # Tailwind configuration
├── tsconfig.json           # TypeScript configuration
├── .env.local              # Environment variables (non in git)
├── .gitignore              # Git ignore rules
├── supabase-schema.sql     # Database schema
└── package.json            # Dependencies
```

---

## Componenti Principali

### 1. App.tsx
**Responsabilità**: Routing e state management globale

**Features**:
- Hash-based routing (`#home`, `#blog`, `#blog/slug`)
- Fetch blog posts da Supabase al mount
- Gestione stati: `currentPage`, `blogPosts`, `isLoadingBlog`, `blogError`
- Navigation handler per cambio pagina

**Pages**:
- `home`: Homepage (HomeV2 — `components/home2/HomeV2.tsx`)
- `blog`: Lista articoli
- `blog-article`: Singolo articolo
- `404`: Not found

### 2. components/home2/HomeV2.tsx
**Responsabilità**: Homepage ufficiale (compone Hero2, Manifesto2, Pipeline2, Agents2, Services2, Marquee, HomeSeoContent, ContactForm, Footer)

### 3. Blog.tsx
**Responsabilità**: indice del blog sul sistema chiaro: hero corto (`SubHero`), griglia di `BlogCard` e chiusura. Form contatti e footer chiari in App.tsx.

**Props**:
```typescript
interface BlogProps {
  posts: BlogPost[];        // Articoli da Supabase (caricati da App.tsx)
  isLoading: boolean;       // Caricamento in corso
  error: string | null;     // Messaggio d'errore
}
```
I link agli articoli sono `<a href>` con `onInternalLink` (niente callback `onArticleClick`).

**Stati UI**:
- Loading: riga di testo `role="status"` (niente spinner)
- Error: riga di testo `role="alert"` (niente retry)
- Empty: card con link a risorse e casi studio (Supabase non configurato o nessun articolo)
- Success: griglia di card (1/2/3 colonne)

### 4. BlogArticle.tsx
**Responsabilità**: singolo articolo sul sistema chiaro

**Props**: `post: BlogPost` e `posts: BlogPost[]` (tutti gli articoli, per i correlati).

**Features**:
- Markdown analizzato da `lib/blogMarkdown.ts` (titoli con id, liste, citazioni, codice, immagini, tabelle), lo stesso parser del mirror statico
- Hero corto (`SubHero`) con categoria come chip, autore, data e tempo di lettura
- Indice dei titoli in card sticky; i click aggiornano l'hash e Indietro/Avanti tornano al titolo (App.tsx)
- Card autore, articoli correlati (`relatedPosts`), chiusura; il form contatti generico segue in App.tsx

### Dati e testi condivisi
- `lib/blogMarkdown.ts`: parser markdown degli articoli, unico per `BlogArticle.tsx` e `scripts/prerender.ts`; controllato da `scripts/verify-blog-markdown.ts` (gira in `npm run build`).
- `data/extraPages.ts`: testi di blog (indice e articolo), partner tecnico e 404; `formatPostDate`, `relatedPosts`, autori.
- `data/companyPages.ts`: recapiti e dati legali (`company`, usati anche da footer, form e schema Organization del prerender), testi di contatti, chi siamo e privacy.
- `data/servicePages.ts`: pacchetti, prezzi derivati (`priceWithFrom`, `automationsPricing`, `homePriceRows`) e FAQ delle pagine servizio.

### 5. ContactForm.tsx
**Responsabilità**: Form contatti con validazione

**Features**:
- Form fields: nome, email, messaggio
- Validazione lato client
- Submit a GoHighLevel webhook
- Success/error feedback
- GSAP animations

---

## Sistema di Blog

### Database: Supabase PostgreSQL

**Tabella**: `blog_posts`

```sql
CREATE TABLE blog_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  content TEXT NOT NULL,       -- Markdown format
  cover_image TEXT NOT NULL,
  category TEXT NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  read_time TEXT NOT NULL,     -- es: "5 min"
  author_name TEXT NOT NULL,
  author_image TEXT NOT NULL,
  published BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW())
);
```

**Indici**:
- `idx_blog_posts_slug` on `slug`
- `idx_blog_posts_date` on `date DESC`
- `idx_blog_posts_published` on `published`

**Row Level Security (RLS)**:
- Public read access: solo post con `published = true`
- Authenticated write access: gestione completa

### API Helper Functions (lib/supabase.ts)

```typescript
// Fetch tutti i post pubblicati
getBlogPosts(): Promise<BlogPost[]>

// Fetch singolo post by slug
getBlogPostBySlug(slug: string): Promise<BlogPost | null>

// Fetch per categoria
getBlogPostsByCategory(category: string): Promise<BlogPost[]>
```

### BlogPost Type

```typescript
interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;          // Markdown
  coverImage: string;       // URL
  category: string;
  date: string;             // ISO date
  readTime: string;         // "5 min"
  author: {
    name: string;
    image: string;          // Path or URL
  };
}
```

---

## Anteprima privata delle bozze

La precedente dashboard React con autenticazione e CRUD è stata rimossa dalla
build pubblica. Creazione, modifica e pubblicazione degli articoli vengono
eseguite da Codex tramite operazioni controllate lato server con la chiave
segreta locale. Il client browser conserva soltanto le query anonime sui post
con `published = true`.

In sviluppo, `server/draftPreviewPlugin.ts` registra middleware Vite con
`apply: 'serve'` sotto `/__draft-preview/`. Il middleware:

- ascolta solo tramite Vite su `127.0.0.1` ed è pensato per Tailscale Serve;
- valida Host e Origin rispetto a `BLOG_PREVIEW_HOST`;
- riceve `BLOG_PREVIEW_KEY` solo in un body POST e usa un confronto timing-safe;
- limita il body del login a 4 KiB e smette subito di conservarne i byte oltre
  il limite;
- emette un cookie firmato di 30 minuti, `HttpOnly`, `Secure` e
  `SameSite=Strict`;
- applica rate limiting per `Tailscale-User-Login` solo dietro peer loopback;
  richieste loopback senza identità condividono un bucket globale e peer non
  loopback non possono influenzare l'identità tramite header;
- applica `no-store`, `noindex`, CSP e frame denial;
- usa `SUPABASE_SECRET_KEY` solo nel processo Vite locale per leggere righe
  con `published = false`;
- espone esclusivamente lista e dettaglio, senza mutation o endpoint di
  pubblicazione.

Il flusso editoriale mantiene la riga su `published = false`, usa questa
anteprima per la revisione e richiede approvazione esplicita prima che Codex
imposti `published = true` lato server. La pubblicazione richiede poi build e
deploy per aggiornare HTML prerenderizzato e sitemap. Non esiste un comando CLI
o endpoint di scrittura incluso nell'applicazione.

Le variabili segrete non hanno prefisso `VITE_`, non sono importate dal codice
client e non vanno configurate su Vercel. Setup e comandi operativi sono in
`README.md` e `.env.example`.

---

## Routing

### Sistema Hash-Based

**Routes**:
```
/                           → Homepage
/#blog                      → Lista blog
/#blog/:slug                → Articolo singolo
/#404                       → Not found
```

**Implementazione** (App.tsx):

```typescript
useEffect(() => {
  const handleHashChange = () => {
    const hash = window.location.hash.slice(1);

    if (hash.startsWith('blog/')) {
      const slug = hash.replace('blog/', '');
      const post = getBlogPostBySlug(slug);

      if (post) {
        setCurrentPage('blog-article');
      } else if (!isLoadingBlog) {
        setCurrentPage('404');
      }
    }
    // ... altri casi
  };

  handleHashChange();
  window.addEventListener('hashchange', handleHashChange);
  return () => window.removeEventListener('hashchange', handleHashChange);
}, [blogPosts, isLoadingBlog]);
```

**Note**:
- Il routing si ri-esegue quando cambiano `blogPosts` o `isLoadingBlog`
- Questo previene 404 falsi durante il caricamento iniziale
- Direct links funzionano correttamente dopo il fetch

---

## Variabili d'Ambiente

**File**: `.env.local` (NON committato su git)

```env
# Site key Cloudflare Turnstile dei form (pubblica)
VITE_TURNSTILE_SITE_KEY=0x4AAAAAAA...

# Supabase Configuration
VITE_SUPABASE_URL=https://xxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...  # ANON key, non service_role!
```

**Accesso in codice**:
```typescript
// browser: solo variabili VITE_ (finiscono nel bundle pubblico)
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
```

**Sicurezza**:
- `.env.local` è escluso da git tramite `*.local` in `.gitignore`
- Usa sempre `VITE_SUPABASE_ANON_KEY` (non service_role) nel browser
- Le chiavi service_role NON possono essere usate client-side
- I form (contatti e supporto app) inviano al backend form-webhooks
  (`https://webhook.q4s.tech`, repo `skebby11/form-webhooks`) tramite `lib/forms.ts`
  e l'helper `lib/q4forms.ts`: Turnstile, origine ammessa, limite di invii, honeypot,
  campi, salvataggio ed email di notifica stanno nel backend. Nel bundle ci sono solo
  gli id degli endpoint e la site key Turnstile, entrambi pubblici. In locale
  (`localhost`) il backend risponde `origin`: è voluto

---

## Build e Deploy

### Development
```bash
npm install
npm run dev
```
- Server: http://127.0.0.1:3000
- Hot Module Replacement attivo

### Production Build
```bash
npm run build
```
- Output: `dist/` directory
- Ottimizzazione automatica + tree-shaking
- Minificazione CSS/JS

### Preview Build
```bash
npm run preview
```
- Test della build di produzione localmente

### Deploy
La cartella `dist/` può essere deployata su:
- Vercel
- Netlify
- Cloudflare Pages
- Qualsiasi hosting statico

### Ottimizzazione immagini (`assets/case-studies-src/` → `public/case-studies/`)
```bash
npm install --no-save --no-package-lock sharp
npm run optimize:images
```
`scripts/optimize-images.mjs` legge ogni PNG sorgente presente in
`assets/case-studies-src/` e scrive in `public/case-studies/` (l'unica
cartella deployata) le varianti da servire:
- `<nome>.webp` — full-size, servito nella pagina (`coverImage`)
- `<nome>-836w.webp` — variante mobile, in `srcset` (`coverImageMobile`)
- `<nome>-og.jpg` — JPG 1200px, usato per `og:image`/`twitter:image`/schema
  (`ogImage`), perché i crawler social non supportano WebP in modo uniforme

Eccezione: i sorgenti con nome che termina in `-poster` (poster statico di un
`<video>`) generano solo il WebP full-size — niente variante `-836w` né
`-og.jpg`, perché il poster non è mai servito in responsive né come
og:image (la pagina usa già la cover principale per quello).

I PNG sorgente restano versionati in `assets/case-studies-src/` (fuori da
`public/`, quindi mai deployati) solo come input della pipeline: non vanno
mai referenziati in `data/caseStudies.ts` né in markup. Sharp non è una
dipendenza del progetto (si installa on demand, come per
`scripts/generate-og-image.mjs`) per non appesantire `npm install` in CI/build
quando non serve rigenerare immagini.

**Configurazione variabili d'ambiente**:
- Su piattaforma di deploy, configura le stesse variabili di `.env.local`
- Assicurati che siano prefissate con `VITE_`

---

## Patterns e Best Practices

### Animazioni GSAP
- Sempre wrappare in `gsap.context()` per cleanup
- Usare `ScrollTrigger` per animations on scroll
- Cleanup nei `return` degli `useEffect`

```typescript
useEffect(() => {
  const ctx = gsap.context(() => {
    gsap.from(ref.current, { ... });
  }, containerRef);

  return () => ctx.revert();
}, []);
```

### State Management
- State locale nei componenti
- Props drilling per comunicazione parent-child
- No Redux/Zustand (app semplice, non necessario)

### TypeScript
- Strict mode enabled
- Definire interfaces per props e data types
- Evitare `any`, usare `unknown` se necessario

### Styling
- Tailwind utility-first
- Custom classes per animazioni complesse
- Responsive design mobile-first

### Performance
- Lazy loading non implementato (bundle piccolo)
- Immagini ottimizzate manualmente
- GSAP tree-shaken automaticamente

---

## Troubleshooting Comuni

### 1. Blog posts non si caricano
- ✅ Verifica `.env.local` con chiavi corrette
- ✅ Controlla che `VITE_SUPABASE_ANON_KEY` sia la chiave `anon`, non `service_role`
- ✅ Verifica RLS policies su Supabase
- ✅ Controlla console browser per errori

### 2. 404 su articoli esistenti
- ✅ Verifica che l'useEffect del routing abbia `[blogPosts, isLoadingBlog]` come dipendenze
- ✅ Controlla che lo slug nel DB corrisponda all'URL
- ✅ Verifica che `published = true` nel DB

### 3. Form non invia
- ✅ Verifica `VITE_TURNSTILE_SITE_KEY` (Vercel o `.env.local`)
- ✅ Controlla nel Network tab la risposta di `POST https://webhook.q4s.tech/v1/submit/frm_…`
  (`origin` = dominio non ammesso nell'endpoint, `captcha` = Turnstile, `validation` = campi)
- ✅ Controlla invii e lavori nel pannello di form-webhooks (`npm run forms -- jobs`)

### 4. Animazioni non funzionano
- ✅ Verifica import di GSAP e plugin
- ✅ Controlla che `gsap.registerPlugin(ScrollTrigger)` sia chiamato
- ✅ Verifica ref nei componenti

---

## Prossimi Sviluppi

### Features Pianificate
- [ ] Sistema di cache per blog posts (React Query)
- [ ] Paginazione blog (se > 20 articoli)
- [ ] Filtri per categoria
- [ ] Search bar per articoli
- [✅] Dashboard blog rimossa dalla build pubblica; manutenzione controllata via Codex lato server
- [ ] Preview mode per bozze
- [ ] Newsletter signup
- [ ] Analytics integration

### Ottimizzazioni
- [ ] Image lazy loading
- [ ] Code splitting per routes
- [ ] Service Worker per offline
- [ ] SEO meta tags dinamici

---

## Contatti e Supporto

**Team Q4 Studio**:
- Nicolò Pozzato - Meta Advertising
- Sebastiano Zanardo - Tech & Development
- Lorenzo Bianchi - AI Automation

**Repository**: [Link al repo quando disponibile]

---

*Questa documentazione deve essere aggiornata ad ogni modifica significativa dell'architettura.*
