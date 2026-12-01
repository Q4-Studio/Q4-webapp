/* ------------------------------------------------------------------ */
/* Parser markdown degli articoli del blog (contenuto da Supabase).     */
/* Unico per components/BlogArticle.tsx (React) e scripts/prerender.ts  */
/* (mirror statico): stessi blocchi, stessi id dei titoli, stesse       */
/* regole sui link. Niente HTML grezzo: solo i costrutti qui sotto.     */
/* ------------------------------------------------------------------ */

export interface TocItem {
  id: string;
  level: 2 | 3;
  label: string;
}

export type ArticleBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string; id?: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: string[]; start?: number }
  | { type: 'quote'; blocks: ArticleBlock[] }
  | { type: 'image'; alt: string; src: string }
  | { type: 'code'; text: string }
  | { type: 'table'; header: string[]; rows: string[][] };

/**
 * Destinazione di un link markdown: ammette un livello di parentesi bilanciate,
 * così `https://it.wikipedia.org/wiki/Lead_(marketing)` non viene troncato.
 */
const LINK_DESTINATION = String.raw`(?:[^()]|\([^()]*\))+`;
const LINK = String.raw`\[[^\]]+\]\(${LINK_DESTINATION}\)`;
const LINK_PARTS = new RegExp(String.raw`^\[([^\]]+)\]\((${LINK_DESTINATION})\)$`);

export const plainText = (value: string): string => value
  .replace(new RegExp(String.raw`\[([^\]]+)\]\(${LINK_DESTINATION}\)`, 'g'), '$1')
  .replace(/\*\*([^*]+)\*\*/g, '$1')
  .replace(/`([^`]+)`/g, '$1')
  .trim();

export const headingSlug = (value: string): string => plainText(value)
  .normalize('NFKD')
  .replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '') || 'sezione';

/**
 * Link ammessi: path interni, ancore, http(s), mailto e tel. Il resto (path
 * relativi, javascript:, data:, ...) diventa testo: rejectedLinks lo segnala
 * nel build.
 */
export const safeLink = (href: string): { href: string; external: boolean } | null => {
  const value = href.trim();
  if ((value.startsWith('/') && !value.startsWith('//')) || /^#[a-z0-9][a-z0-9_-]*$/i.test(value)) {
    return { href: value, external: false };
  }
  if (/^https?:\/\/[^/\s]/i.test(value)) return { href: value, external: true };
  if (/^(mailto|tel):\S/i.test(value)) return { href: value, external: false };
  return null;
};

/** Destinazioni dei link scartati da safeLink: le stampa il prerender, così chi scrive se ne accorge. */
export const rejectedLinks = (content: string): string[] => [...content.matchAll(new RegExp(LINK, 'g'))]
  .map((match) => match[0].match(LINK_PARTS)?.[2] ?? '')
  .filter((href) => !safeLink(href));

/** Immagini ammesse: path interni e https. */
const safeImage = (src: string): string | null => {
  const value = src.trim();
  return (value.startsWith('/') && !value.startsWith('//')) || value.startsWith('https://') ? value : null;
};

export type InlineToken =
  | { type: 'text'; text: string }
  | { type: 'strong'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; text: string; href: string; external: boolean; code?: boolean };

/** Grassetto, codice e link inline. */
export const inlineTokens = (value: string): InlineToken[] => value
  .split(new RegExp(String.raw`(\*\*[^*]+\*\*|${'`'}[^${'`'}]+${'`'}|${LINK})`, 'g'))
  .filter(Boolean)
  .map((token): InlineToken => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) return { type: 'strong', text: token.slice(2, -2) };
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) return { type: 'code', text: token.slice(1, -1) };
    const link = token.match(LINK_PARTS);
    if (link) {
      const destination = safeLink(link[2]);
      // [`ad_user_data`](url): testo del link in codice, senza i backtick.
      const code = /^`[^`]+`$/.test(link[1]);
      const text = code ? link[1].slice(1, -1) : link[1];
      return destination ? { type: 'link', text, ...destination, code } : { type: code ? 'code' : 'text', text };
    }
    return { type: 'text', text: token };
  });

const tableCells = (line: string): string[] => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
/**
 * Riga divisoria di una tabella: contiene almeno un `|` e solo celle di
 * trattini (con i due punti dell'allineamento). Un `---` nudo non lo è: resta
 * una riga orizzontale/paragrafo, anche sotto una riga che contiene `|`.
 */
const isTableDivider = (line: string): boolean => {
  const value = line.trim();
  return value.includes('|') && /^[\s|:-]+$/.test(value) && tableCells(value).every((cell) => /^:?-+:?$/.test(cell));
};

/**
 * Id che la pagina dell'articolo usa già: route con hash di App.tsx
 * (HASH_ROUTES), sezione e campi del form contatti, hero, indice. Un titolo con
 * lo stesso slug ("Contatti", "Privacy", "Email") li coprirebbe, e il click
 * nell'indice cambierebbe pagina o porterebbe al titolo invece che al form:
 * il suo id diventa `sezione-<slug>`.
 */
const RESERVED_IDS = new Set([
  'home', 'privacy', 'app-support', '404', 'contatti', 'hero', 'root',
  'name', 'email', 'phone', 'company', 'subject', 'message',
  'article-toc-title', 'altri-articoli',
]);

const ORDERED_ITEM = /^(\d+)\.\s+(.+)$/;
const UNORDERED_ITEM = /^[-*]\s+(.+)$/;

const parseBlocks = (lines: string[], toc: TocItem[] | null, headingCounts: Map<string, number>): ArticleBlock[] => {
  const blocks: ArticleBlock[] = [];
  let listItems: string[] = [];
  let listOrdered = false;
  let listStart = 1;

  const flushList = () => {
    if (listItems.length) {
      blocks.push(listOrdered && listStart !== 1
        ? { type: 'list', ordered: true, items: listItems, start: listStart }
        : { type: 'list', ordered: listOrdered, items: listItems });
    }
    listItems = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();

    // Blocco di codice recintato: tutto fino alla chiusura, testo letterale.
    if (line.startsWith('```')) {
      flushList();
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        code.push(lines[i]);
        i += 1;
      }
      blocks.push({ type: 'code', text: code.join('\n') });
      continue;
    }

    // Citazione: righe consecutive con ">", contenuto analizzato come blocchi.
    if (line.startsWith('>')) {
      flushList();
      const inner: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        inner.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      i -= 1;
      blocks.push({ type: 'quote', blocks: parseBlocks(inner, null, headingCounts) });
      continue;
    }

    // Tabella: riga di intestazione con `|` seguita dalla riga divisoria. Le
    // righe proseguono finché iniziano con `|`; se l'intestazione non ha il
    // `|` iniziale, finché hanno `|` e lo stesso numero di celle. Un paragrafo
    // con `|` dopo la tabella non ne fa parte.
    if (line.includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
      flushList();
      const header = tableCells(line);
      const leadingPipe = line.startsWith('|');
      const isRow = (value: string) => (leadingPipe
        ? value.startsWith('|')
        : value.includes('|') && tableCells(value).length === header.length);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && isRow(lines[i].trim())) {
        rows.push(tableCells(lines[i]));
        i += 1;
      }
      i -= 1;
      blocks.push({ type: 'table', header, rows });
      continue;
    }

    const image = line.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/);
    if (image) {
      flushList();
      const src = safeImage(image[2]);
      if (src) blocks.push({ type: 'image', alt: image[1], src });
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushList();
      const level = heading[1].length as 1 | 2 | 3;
      const text = heading[2];
      if ((level === 2 || level === 3) && toc) {
        const slug = headingSlug(text);
        const base = RESERVED_IDS.has(slug) ? `sezione-${slug}` : slug;
        const occurrence = (headingCounts.get(base) || 0) + 1;
        headingCounts.set(base, occurrence);
        const id = occurrence === 1 ? base : `${base}-${occurrence}`;
        blocks.push({ type: 'heading', level, text, id });
        toc.push({ id, level, label: plainText(text) });
      } else {
        blocks.push({ type: 'heading', level, text });
      }
      continue;
    }

    const orderedItem = line.match(ORDERED_ITEM);
    const unorderedItem = line.match(UNORDERED_ITEM);
    if (orderedItem || unorderedItem) {
      const ordered = Boolean(orderedItem);
      const item = orderedItem ? orderedItem[2] : unorderedItem?.[1];
      if (!item) continue;
      if (listItems.length && ordered !== listOrdered) flushList();
      if (!listItems.length) listStart = orderedItem ? Number(orderedItem[1]) : 1;
      listOrdered = ordered;
      listItems.push(item);
      continue;
    }

    // Riga vuota tra due voci dello stesso elenco (`1. A`, riga vuota, `2. B`):
    // l'elenco continua, invece di diventare tanti elenchi numerati da 1.
    if (!line && listItems.length) {
      let next = i + 1;
      while (next < lines.length && !lines[next].trim()) next += 1;
      const nextLine = next < lines.length ? lines[next].trim() : '';
      if ((listOrdered ? ORDERED_ITEM : UNORDERED_ITEM).test(nextLine)) continue;
    }

    flushList();
    if (line) blocks.push({ type: 'paragraph', text: line });
  }

  flushList();
  return blocks;
};

/** Blocchi dell'articolo e indice dei titoli h2/h3 (con id univoci). */
export const parseArticle = (content: string): { blocks: ArticleBlock[]; toc: TocItem[] } => {
  const toc: TocItem[] = [];
  const blocks = parseBlocks(content.trim().split(/\r?\n/), toc, new Map());
  return { blocks, toc };
};
