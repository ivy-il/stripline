import type { AlbumSpread } from "./album";

/**
 * The flip book's leaves (rejects doc, sections 4–5). Every product opens on its own leaf (the room photo with the
 * name and a short summary), and the next leaf holds its details (product photo, full description, usage, sizes,
 * documents). A description too long for one leaf continues on the next one, so the text stays readable without
 * scrolling inside the page.
 *
 * On a wider screen a leaf is an open spread (two printed pages); on a phone, one printed page.
 */
export type LeafKind = "open" | "details" | "more";
export type Leaf = {
  kind: LeafKind;
  spread: AlbumSpread;
  /** Index of the product in the catalogue (its opening leaf is where the table of contents and ?product= go). */
  product: number;
  /** The description text on this leaf (details and continuation leaves). */
  text: string;
  /** True on the leaf that carries the documents (drawing, installation, PDF): the last leaf of the product. */
  actions: boolean;
};
export type BookMode = "spread" | "single";

/** Characters of description that fit on a leaf beside the other details, and on a continuation leaf. */
const FIT: Record<BookMode, { details: number; more: number }> = {
  spread: { details: 700, more: 1400 },
  single: { details: 220, more: 520 },
};

/** Splits text at a sentence end (else a space) no later than `max` characters. */
function cut(text: string, max: number): [string, string] {
  if (text.length <= max) return [text, ""];
  const head = text.slice(0, max);
  const stops = [head.lastIndexOf(". "), head.lastIndexOf(".\n"), head.lastIndexOf("\n")].filter((i) => i > max * 0.5);
  const at = stops.length ? Math.max(...stops) + 1 : head.lastIndexOf(" ") > max * 0.5 ? head.lastIndexOf(" ") : max;
  return [text.slice(0, at).trim(), text.slice(at).trim()];
}

export function buildLeaves(spreads: AlbumSpread[], mode: BookMode): Leaf[] {
  const fit = FIT[mode];
  const leaves: Leaf[] = [];
  spreads.forEach((spread, product) => {
    leaves.push({ kind: "open", spread, product, text: "", actions: false });
    const [first, rest] = cut(spread.fullDescription, fit.details);
    const parts = [first];
    let left = rest;
    while (left) {
      const [part, after] = cut(left, fit.more);
      parts.push(part);
      left = after;
    }
    parts.forEach((text, i) => leaves.push({ kind: i === 0 ? "details" : "more", spread, product, text, actions: i === parts.length - 1 }));
  });
  return leaves;
}

/** Printed pages per leaf: an open spread has two, a phone page one. */
export const pagesPerLeaf = (mode: BookMode) => (mode === "spread" ? 2 : 1);

/** The printed page numbers of a leaf, in reading order (on a spread: the right page, then the left). */
export function leafPages(leaf: number, mode: BookMode): number[] {
  const per = pagesPerLeaf(mode);
  return Array.from({ length: per }, (_, i) => leaf * per + i + 1);
}

/** The leaf that shows a printed page number. */
export function leafOfPage(page: number, mode: BookMode): number {
  return Math.floor((page - 1) / pagesPerLeaf(mode));
}

/** The opening leaf of a product. */
export function openingLeaf(leaves: Leaf[], product: number): number {
  return Math.max(0, leaves.findIndex((l) => l.product === product && l.kind === "open"));
}

/** The table of contents: each family with its first and last printed page. */
export function contentsRows(leaves: Leaf[], mode: BookMode): { family: string; familyEn: string; leaf: number; from: number; to: number }[] {
  const rows: { family: string; familyEn: string; leaf: number; from: number; to: number }[] = [];
  leaves.forEach((l, i) => {
    const pages = leafPages(i, mode);
    const row = rows.find((r) => r.family === l.spread.familyName);
    if (row) row.to = pages[pages.length - 1];
    else rows.push({ family: l.spread.familyName, familyEn: l.spread.familyNameEn, leaf: i, from: pages[0], to: pages[pages.length - 1] });
  });
  return rows;
}
