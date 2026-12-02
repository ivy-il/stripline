"use client";

/* eslint-disable @next/next/no-img-element */
import { Download, FileText, PencilRuler, Ruler } from "lucide-react";
import { BOOK_PRODUCT_SIZES, BOOK_SCENE_SIZES } from "@/lib/media-sizes";
import type { AlbumLabels, AlbumSpread } from "@/lib/album";
import type { Leaf } from "@/lib/book-leaves";
import type { BookAct } from "./BookPopupPages";
import "./catalog-pages.css";

/**
 * The flip book's pages (rejects doc, sections 4–6), one template for every product:
 *  - opening: the room photo over 70% of the open spread (65% on a narrower screen), from the right page across the
 *    fold, and on the rest of the left page the name, a summary of up to four lines and the PDF button, always in
 *    the same place. No dark box over the photo.
 *  - details (the next leaf): the product photo, the full description, the usage, sizes and finish, and the
 *    documents in a fixed actions area of buttons of one size.
 *  - continuation: the rest of a long description.
 * On a phone a leaf is one portrait page: the opening has the name and summary on its top 40% and the photo on its
 * bottom 60%. Every page has its printed number, the same one the table of contents and "go to page" use.
 */
type Props = { leaf: Leaf; labels: AlbumLabels; onAct: (slug: string, act: BookAct) => void; sharp?: boolean; pages: number[] };

const stop = (e: React.SyntheticEvent) => e.stopPropagation();
/** Falls back to the original file (the src) when a resized copy from the srcset fails to load. */
const original = (e: React.SyntheticEvent<HTMLImageElement>) => { if (e.currentTarget.hasAttribute("srcset")) e.currentTarget.removeAttribute("srcset"); };

function Num({ n }: { n: number }) {
  return <span className="cb-num" aria-label={`עמוד ${n}`}>{String(n).padStart(2, "0")}</span>;
}

function Photo({ spread: s, sharp }: { spread: AlbumSpread; sharp: boolean }) {
  return (
    <img
      className="cb-photo"
      draggable={false}
      src={s.scene}
      srcSet={s.sceneSrcSet}
      sizes={BOOK_SCENE_SIZES}
      alt={`${s.name} מותקן בחלל`}
      loading={sharp ? "eager" : "lazy"}
      onError={original}
      style={s.sceneFocus ? { objectPosition: s.sceneFocus } : undefined}
    />
  );
}

function Pdf({ slug, label, className = "cb-btn cb-btn-pdf" }: { slug: string; label: string; className?: string }) {
  return (
    <a className={className} href={`/products/${slug}/sheet?download=1`} target="_blank" rel="noopener" onClick={stop}>
      <Download aria-hidden="true" strokeWidth={1.5} /> <span>{label}</span>
    </a>
  );
}

/** Family › product, at the top of a page. */
function Crumb({ spread: s, details = false }: { spread: AlbumSpread; details?: boolean }) {
  const [family, sub] = s.familyName.split("|").map((x) => x.trim());
  return (
    <span className="cb-crumb">
      <span>{family}</span>
      {sub ? <><span aria-hidden="true">/</span><span>{sub}</span></> : null}
      {details ? <><span aria-hidden="true">/</span><span>פרטי המוצר</span></> : null}
    </span>
  );
}

/** The documents: the same buttons, of one size, in the same place on every details page. */
function Actions({ spread: s, labels, onAct }: { spread: AlbumSpread; labels: AlbumLabels; onAct: Props["onAct"] }) {
  return (
    <span className="cb-acts">
      {s.hasSizes && (
        <a className="cb-btn" href={`/products/${s.slug}#sizes`} onClick={stop}>
          <Ruler aria-hidden="true" strokeWidth={1.4} /> <span>מידות</span>
        </a>
      )}
      {s.hasDrawing && (
        <button type="button" className="cb-btn" onClick={(e) => { stop(e); onAct(s.slug, "drawing"); }}>
          <PencilRuler aria-hidden="true" strokeWidth={1.4} /> <span>{labels.pp_drawing}</span>
        </button>
      )}
      {s.hasInstall && (
        <button type="button" className="cb-btn" onClick={(e) => { stop(e); onAct(s.slug, "install"); }}>
          <FileText aria-hidden="true" strokeWidth={1.4} /> <span>{labels.pp_install}</span>
        </button>
      )}
      <Pdf slug={s.slug} label={labels.pp_sheet_btn} className="cb-btn cb-btn-dark" />
    </span>
  );
}

function ProductThumb({ spread: s, sharp, onAct }: { spread: AlbumSpread; sharp: boolean; onAct: Props["onAct"] }) {
  return (
    <button type="button" className="cb-thumb" onClick={(e) => { stop(e); onAct(s.slug, "zoom"); }} aria-label={`הגדלת התמונה של ${s.name}`}>
      <img draggable={false} src={s.image} srcSet={s.imageSrcSet} sizes={BOOK_PRODUCT_SIZES} alt={s.name} loading={sharp ? "eager" : "lazy"} onError={original} />
    </button>
  );
}

function Rows({ spread: s }: { spread: AlbumSpread }) {
  const finish = s.materials.slice(0, 2).join(" · ");
  return (
    <>
      {s.usage && <span className="cb-row"><b>שימוש</b><span>{s.usage}</span></span>}
      {finish && <span className="cb-row"><b>גימור</b><span>{finish}</span></span>}
    </>
  );
}

/* ---------------------------------- the open spread (two pages) ---------------------------------- */

/** One page of an open spread. `side` is where the page lies: the right page is read first. */
export function SpreadLeafPage({ leaf, labels, onAct, sharp = false, pages, side }: Props & { side: "right" | "left" }) {
  const s = leaf.spread;
  const n = side === "right" ? pages[0] : pages[1];
  if (leaf.kind === "open") {
    return (
      <span className={`album-face cb-page cb-open cb-${side}`}>
        <span className="cb-photo-box"><Photo spread={s} sharp={sharp} /></span>
        {side === "left" && (
          <span className="cb-open-text">
            <Crumb spread={s} />
            <span className="cb-name">{s.name}</span>
            <span className="cb-summary">{s.summary}</span>
            <Pdf slug={s.slug} label={labels.pp_sheet_btn} />
          </span>
        )}
        <Num n={n} />
      </span>
    );
  }
  // Details (and continuation): the right page has the product and its text, the left page the specification and
  // the documents.
  if (side === "right") {
    return (
      <span className={`album-face cb-page cb-details cb-right${leaf.kind === "more" ? " cb-more" : ""}`}>
        <span className="cb-head">
          <Crumb spread={s} details />
          <span className="cb-name cb-name-sm">{s.name}</span>
        </span>
        {leaf.kind === "details" && <ProductThumb spread={s} sharp={sharp} onAct={onAct} />}
        {leaf.text && <span className="cb-text">{leaf.text}</span>}
        <Num n={n} />
      </span>
    );
  }
  return (
    <span className="album-face cb-page cb-details cb-left">
      {leaf.kind === "details" && (
        <span className="cb-spec">
          <Rows spread={s} />
          {s.sizes.length > 0 && (
            <span className="cb-row cb-row-list">
              <b>מידות</b>
              <span className="cb-sizes">{s.sizes.slice(0, 6).map((x) => <span key={x}>{x}</span>)}</span>
            </span>
          )}
        </span>
      )}
      {leaf.actions && <Actions spread={s} labels={labels} onAct={onAct} />}
      <Num n={n} />
    </span>
  );
}

/* ------------------------------------- the phone's single page ------------------------------------- */

export function PhoneLeafPage({ leaf, labels, onAct, sharp = false, pages }: Props) {
  const s = leaf.spread;
  if (leaf.kind === "open") {
    return (
      <span className="album-face cb-page cb-phone cb-phone-open">
        <span className="cb-phone-top">
          <span className="cb-topline"><Crumb spread={s} /><Num n={pages[0]} /></span>
          <span className="cb-name">{s.name}</span>
          <span className="cb-summary">{s.summary}</span>
          <a className="cb-pdf-link" href={`/products/${s.slug}/sheet?download=1`} target="_blank" rel="noopener" onClick={stop}>{labels.pp_sheet_btn}</a>
        </span>
        <span className="cb-phone-photo"><Photo spread={s} sharp={sharp} /></span>
      </span>
    );
  }
  return (
    <span className={`album-face cb-page cb-phone cb-phone-details${leaf.kind === "more" ? " cb-more" : ""}`}>
      <span className="cb-topline"><Crumb spread={s} details /><Num n={pages[0]} /></span>
      <span className="cb-name cb-name-sm">{s.name}</span>
      {leaf.kind === "details" && <ProductThumb spread={s} sharp={sharp} onAct={onAct} />}
      {leaf.kind === "details" && s.usage && <span className="cb-row"><b>שימוש</b><span>{s.usage}</span></span>}
      {leaf.kind === "details" && s.materials.length > 0 && <span className="cb-row"><b>גימור</b><span>{s.materials.slice(0, 2).join(" · ")}</span></span>}
      {leaf.text && (
        <span className="cb-block">
          {leaf.kind === "details" && <b>תיאור</b>}
          <span className="cb-text">{leaf.text}</span>
        </span>
      )}
      {leaf.actions && <Actions spread={s} labels={labels} onAct={onAct} />}
    </span>
  );
}
