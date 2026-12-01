// Controllo rapido del parser markdown del blog (lib/blogMarkdown.ts): tabelle,
// id dei titoli, elenchi, link con parentesi e schemi dei link ammessi. Gira in
// `npm run build`.
import { inlineTokens, parseArticle, rejectedLinks, safeLink } from '../lib/blogMarkdown.ts';
import assert from 'node:assert/strict';
const types = (md: string) => parseArticle(md).blocks.map((b) => b.type);
// 1. '---' nudo sotto una riga con '|': niente tabella
assert.deepEqual(types('Prezzo | durata\n---\nTesto'), ['paragraph', 'paragraph', 'paragraph']);
// 2. tabella normale
const t = parseArticle('| A | B |\n| --- | :-: |\n| 1 | 2 |\n| 3 | 4 |').blocks[0];
assert.equal(t.type, 'table'); assert.deepEqual((t as any).rows, [['1', '2'], ['3', '4']]);
// 3. paragrafo con '|' dopo la tabella: non è una riga
assert.deepEqual(types('| A | B |\n|---|---|\n| 1 | 2 |\nPiano base | piano pro a confronto'), ['table', 'paragraph']);
// 4. tabella senza pipe iniziale: righe con lo stesso numero di celle
const t2 = parseArticle('A | B\n--- | ---\n1 | 2\nfrase con | due | pipe').blocks;
assert.equal(t2[0].type, 'table'); assert.equal((t2[0] as any).rows.length, 1); assert.equal(t2[1].type, 'paragraph');
// 5. divisoria senza trattini
assert.deepEqual(types('A | B\n| : |'), ['paragraph', 'paragraph']);
// 6. titoli con lo slug di un id già usato dalla pagina: id con prefisso
const ids = parseArticle('## Contatti\n## Privacy\n### Email\n## Costi').toc.map((item) => item.id);
assert.deepEqual(ids, ['sezione-contatti', 'sezione-privacy', 'sezione-email', 'costi']);
// 7. righe vuote tra le voci: un solo elenco
const list = parseArticle('1. A\n\n2. B\n\n3. C\n\nDopo').blocks;
assert.equal(list.length, 2); assert.deepEqual((list[0] as any).items, ['A', 'B', 'C']); assert.equal(list[1].type, 'paragraph');
assert.deepEqual(types('- a\n\n1. b'), ['list', 'list']);
// 8. elenco numerato che riparte dopo un paragrafo: start
const resumed = parseArticle('1. A\n\nNota\n\n2. B').blocks;
assert.equal((resumed[0] as any).start, undefined); assert.equal((resumed[2] as any).start, 2);
// 9. parentesi nell'URL del link
const paren = inlineTokens('[fonte](https://it.wikipedia.org/wiki/Lead_(marketing)) e [due](/b) (nota)');
assert.deepEqual(paren[0], { type: 'link', text: 'fonte', href: 'https://it.wikipedia.org/wiki/Lead_(marketing)', external: true, code: false });
assert.deepEqual(paren.slice(1).map((t) => t.type === 'link' ? t.href : t.text), [' e ', '/b', ' (nota)']);
// 10. schemi ammessi e scartati
assert.equal(safeLink('http://example.it')?.external, true);
assert.equal(safeLink('tel:+390451234567')?.external, false);
assert.equal(safeLink('javascript:alert(1)'), null);
assert.equal(safeLink('blog/altro'), null);
assert.deepEqual(rejectedLinks('[a](/ok) [b](blog/altro) [c](javascript:alert(1)) [d](tel:123)'), ['blog/altro', 'javascript:alert(1)']);
console.log('blogMarkdown: ok');
