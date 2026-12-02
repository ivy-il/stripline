"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AlbumLabels } from "@/lib/album";
import { contentsRows, leafOfPage, leafPages, pagesPerLeaf, type BookMode, type Leaf } from "@/lib/book-leaves";
import { fill } from "@/components/design/Rich";

/**
 * One navigation row attached to the book (rejects doc, section 5): the table of contents (each family with the
 * printed pages it takes), the previous / next arrows and "go to page", which uses the same printed numbers as the
 * pages. On a phone the row holds the contents and the arrows only, and "go to page" sits inside the contents panel.
 * `tools` false keeps the arrows alone (the home page's short book).
 */
export default function CatalogTools({ leaves, mode, labels, current, onGo, tools = true }: {
  leaves: Leaf[]; mode: BookMode; labels: AlbumLabels; current: number; onGo: (leaf: number) => void; tools?: boolean;
}) {
  const toc = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const single = mode === "single";
  const total = leaves.length * pagesPerLeaf(mode);
  const last = leaves.length - 1;

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => { if (!toc.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const rows = useMemo(() => contentsRows(leaves, mode), [leaves, mode]);
  const currentFamily = leaves[current]?.spread.familyName;
  const pages = leafPages(current, mode);

  const jump = (event: React.FormEvent) => {
    event.preventDefault();
    const n = parseInt(value.replace(/[^0-9]/g, ""), 10);
    if (!(n >= 1 && n <= total)) { setError(fill(labels.catalog_jump_err, { total })); return; }
    setError("");
    setValue("");
    setOpen(false);
    onGo(leafOfPage(n, mode));
  };

  const jumpEl = (
    <form className="jump" noValidate onSubmit={jump}>
      <label htmlFor="jump-n">{labels.catalog_jump}</label>
      <input
        id="jump-n"
        className="pill"
        type="text"
        inputMode="numeric"
        placeholder={`1–${total}`}
        autoComplete="off"
        value={value}
        onChange={(event) => { setValue(event.target.value); setError(""); }}
        aria-invalid={error ? "true" : undefined}
        aria-describedby="jump-err"
      />
      <button type="submit" className="pill">{labels.catalog_go}</button>
      <span className="jump-err" id="jump-err" aria-live="polite">{error}</span>
    </form>
  );

  const tocEl = (
    <div ref={toc} className="toc">
      <button ref={button} type="button" className="pill" aria-expanded={open} aria-controls="toc-list" onClick={() => setOpen(!open)}>
        <svg width="14" height="10" viewBox="0 0 14 10" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="M0 1h14M0 5h14M0 9h14" /></svg>
        {labels.catalog_toc}
        <svg className="chev" width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
      </button>
      <div className="toc-list" id="toc-list" hidden={!open}>
        {single && <div className="toc-jump">{jumpEl}</div>}
        <ul>
          {rows.map((row) => {
            const [name, sub] = row.family.split("|").map((x) => x.trim());
            return (
              <li key={row.family}>
                <button type="button" aria-current={row.family === currentFamily ? "true" : "false"} onClick={() => { onGo(row.leaf); setOpen(false); button.current?.focus(); }}>
                  <span className="toc-name"><b>{name}</b>{sub && <span>{sub}</span>}</span>
                  <span className="pn">{labels.catalog_page} <bdi dir="ltr">{row.from === row.to ? row.from : `${row.from}–${row.to}`}</bdi></span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );

  // Hebrew reads right to left: the right arrow goes back, the left arrow goes on.
  const arrows = (
    <div className="book-arrows">
      <button type="button" className="pill book-arrow" aria-label="העמוד הקודם" disabled={current <= 0} onClick={() => onGo(current - 1)}>
        <ChevronRight aria-hidden="true" strokeWidth={1.5} />
      </button>
      <span className="book-at" aria-live="polite">{pages.join("–")} / {total}</span>
      <button type="button" className="pill book-arrow" aria-label="העמוד הבא" disabled={current >= last} onClick={() => onGo(current + 1)}>
        <ChevronLeft aria-hidden="true" strokeWidth={1.5} />
      </button>
    </div>
  );

  return (
    <div className="book-tools" dir="rtl">
      {tools && tocEl}
      {arrows}
      {tools && !single && jumpEl}
    </div>
  );
}
