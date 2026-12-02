/** Slim product row used by header search and the products page browser. */
export type SearchableProduct = {
  slug: string;
  code: string;
  name: string;
  family: string;
  familyName: string;
  nameEn?: string;
  codes?: string[];
  image?: string;
};

/**
 * Every apostrophe / geresh / gershayim form a visitor may type: Hebrew geresh ׳ and gershayim ״, the straight
 * ' and ", the curly ‘ ’ “ ” (phones type these), the backtick and the acute accent. "ג׳ט", "ג'ט", "ג’ט" and "גט"
 * all become "גט".
 */
const QUOTES = /[׳״'"‘’‚‛“”„`´]/g;

/** Collapse spaces, punctuation and every quote form so names (and internal codes) match forgivingly. */
export function normalizeQuery(s: string): string {
  return (s || "").toLowerCase().replace(QUOTES, "").replace(/[\s\-–—_/.,|()]+/g, "");
}

/** The query's words, each normalized; "מפזר ג'ט" → ["מפזר", "גט"]. */
function queryWords(query: string): string[] {
  return (query || "").toLowerCase().replace(QUOTES, "").split(/[\s\-–—_/.,|()]+/).map(normalizeQuery).filter(Boolean);
}

/** One searchable string per product: name (Hebrew + English), family, and the internal codes (never shown). */
function haystack(product: SearchableProduct): string {
  return [product.name, product.nameEn, product.familyName, product.code, ...(product.codes ?? [])]
    .filter(Boolean)
    .map((s) => normalizeQuery(s as string))
    .join("|");
}

/** Every word of the query appears somewhere in the product's name, family or internal code, in any order. */
export function productMatches(product: SearchableProduct, words: string[] | string): boolean {
  const list = typeof words === "string" ? queryWords(words) : words;
  if (!list.length) return false;
  const hay = haystack(product);
  return list.every((w) => hay.includes(w));
}

/** Higher = better: the whole name, then a name that starts with the query, then a name hit, then the rest. */
function matchScore(product: SearchableProduct, needle: string, words: string[]): number {
  const name = normalizeQuery(product.name);
  const nameEn = normalizeQuery(product.nameEn || "");
  const code = normalizeQuery(product.code);
  if (code && code === needle) return 100;
  if ((product.codes ?? []).some((c) => normalizeQuery(c) === needle)) return 90;
  if (name === needle || nameEn === needle) return 80;
  if (name.startsWith(needle) || nameEn.startsWith(needle)) return 60;
  if (name.includes(needle)) return 40;
  if (words.every((w) => name.includes(w))) return 30;
  return 0;
}

/**
 * Empty / whitespace query → `null` (caller shows the idle UI).
 * Otherwise the matching products, best match first, then in catalogue order.
 */
export function filterProducts<T extends SearchableProduct>(products: T[], query: string): T[] | null {
  const needle = normalizeQuery(query);
  const words = queryWords(query);
  if (!needle || !words.length) return null;
  return products
    .map((p, index) => ({ p, index, score: matchScore(p, needle, words) }))
    .filter(({ p }) => productMatches(p, words))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ p }) => p);
}
