"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Arrow from "@/components/design/Arrow";
import ProductCard from "@/components/products/ProductCard";
import { backdropClass } from "@/lib/grey-backdrop";
import { filterProducts, type SearchableProduct } from "@/lib/product-search";
import type { Product } from "@/lib/types";

export type BrowserFamily = { slug: string; name: string; text: string; image: string };

/** Families grid when idle; product cubes when searching. */
export default function FamilyBrowser({
  families,
  products,
  labels,
  initialQuery = "",
}: {
  families: BrowserFamily[];
  products: Product[];
  labels: { search: string; none: string; cardMore: string };
  initialQuery?: string;
}) {
  const [q, setQ] = useState(initialQuery);
  useEffect(() => {
    setQ(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (q.trim()) url.searchParams.set("q", q.trim());
    else url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  }, [q]);

  const searchable = useMemo<SearchableProduct[]>(() => {
    const names = new Map(families.map((f) => [f.slug, f.name]));
    return products.map((p) => ({
      slug: p.slug,
      code: p.code,
      name: p.name_he,
      family: p.family,
      // Every family the product is in, so "דקור" finds the decor products by their family as well as by name.
      familyName: (p.families?.length ? p.families : [p.family]).map((f) => names.get(f) ?? "").join(" "),
      nameEn: p.name,
      codes: p.codes,
    }));
  }, [products, families]);
  const bySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);
  const hits = useMemo(() => filterProducts(searchable, q), [q, searchable]);
  const hitProducts = hits?.map((h) => bySlug.get(h.slug)).filter((p): p is Product => Boolean(p)) ?? null;

  return (
    <>
      <div className="psearch">
        <label htmlFor="psq">{labels.search}</label>
        <input
          id="psq"
          type="search"
          placeholder={labels.search}
          autoComplete="off"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M20 20l-4.8-4.8" />
        </svg>
      </div>

      {hitProducts ? (
        hitProducts.length === 0 ? (
          <p className="psearch-none" aria-live="polite">
            {labels.none}
          </p>
        ) : (
          <div className="pgrid" id="searchgrid" aria-live="polite">
            {hitProducts.map((p) => (
              <ProductCard key={p.slug} product={p} more={labels.cardMore} />
            ))}
          </div>
        )
      ) : (
        <div className="bento" id="famgrid">
          {families.map((f) => (
            <Link
              key={f.slug}
              className="tile w3"
              href={`/products/family/${f.slug}`}
              aria-label={`${f.name}, לכל המוצרים במשפחה`}
            >
              <div className="ph">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.image} alt="" loading="lazy" className={backdropClass(f.image)} />
              </div>
              <div className="tx">
                <h2>{f.name}</h2>
                <p>{f.text}</p>
                {/* The action under the description; the arrow beside it shows on desktop only. */}
                <span className="go">
                  <span>למוצרים במשפחה</span>
                  <Arrow size={18} />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
