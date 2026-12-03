import type { AlbumSpread } from "./album";

/**
 * The flip book's leaves. Every product takes two printed pages (the client's wish, December 2026):
 *  - on a wider screen, one open spread at 70/30: the room photo from the right page across the fold, and the
 *    product's details on the rest of the left page;
 *  - on a phone (one page at a time), an opening page (name, summary, the room photo) and a details page.
 * The description is not continued onto more pages: what does not fit fades out, with a link to the product page.
 */
export type LeafKind = "open" | "details";
export type Leaf = {
  kind: LeafKind;
  spread: AlbumSpread;
  /** Index of the product in the catalogue (its opening leaf is where the table of contents and ?product= go). */
  product: number;
};
export type BookMode = "spread" | "single";

export function buildLeaves(spreads: AlbumSpread[], mode: BookMode): Leaf[] {
  return spreads.flatMap((spread, product): Leaf[] =>
    mode === "spread" ? [{ kind: "open", spread, product }] : [{ kind: "open", spread, product }, { kind: "details", spread, product }],
  );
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
