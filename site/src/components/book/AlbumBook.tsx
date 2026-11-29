"use client";

import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import CatalogTools from "./CatalogTools";
import ProductPopup from "@/components/products/ProductPopup";
import ProductActions from "@/components/products/ProductActions";
import { BookInfoPage, BookSpreadPage, BookWidePage, type BookAct } from "./BookPopupPages";
import type { ProductLabels } from "@/lib/product-labels";
import type { Product } from "@/lib/types";
import { Lg } from "@/components/design/Arrow";
import { BOOK_PRODUCT_SIZES, BOOK_SCENE_SIZES } from "@/lib/media-sizes";
import { rememberBookPlace, restoreBookPlace } from "@/lib/book-place";
import type { AlbumLabels, AlbumSpread } from "@/lib/album";

const MOBILE = "(max-width: 767px)";
/**
 * The book in the popup's design on a wider screen: false = the open book as a magazine spread (the photo across
 * both pages, turning on the middle); true = one wide 70/30 page per product that turns as a whole.
 */
const BOOK_WIDE_PAGE = false;
const subscribeMobile = (notify: () => void) => {
  const query = window.matchMedia(MOBILE);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

/** Falls back to the original file (the src) when a resized copy from the srcset fails to load. */
function useOriginalOnError() {
  return (event: React.SyntheticEvent<HTMLImageElement>) => {
    const img = event.currentTarget;
    if (img.hasAttribute("srcset")) img.removeAttribute("srcset");
  };
}

/** Loads an image the way the book will show it, so the browser picks the same copy from the srcset. */
function warm(src: string, srcSet: string | undefined, sizes: string) {
  const image = new Image();
  if (srcSet) {
    image.sizes = sizes;
    image.srcset = srcSet;
  }
  image.src = src;
}

/**
 * The STRIPLINE flip book. Every open spread pairs an atmosphere photo with the product's page;
 * phones get one product page at a time. The pages turn like paper: drag them with the mouse or a
 * finger (or use the contents and "go to page"). Hovering the product photo shows its PDF
 * download, and clicking a product opens its page.
 */
export default function AlbumBook({ spreads, labels, tools = false, start = 0, cta }: { spreads: AlbumSpread[]; labels: AlbumLabels; tools?: boolean; start?: number; cta?: React.ReactNode }) {
  const mobile = useSyncExternalStore(subscribeMobile, () => window.matchMedia(MOBILE).matches, () => false);
  const router = useRouter();
  const paper = useRef<PaperBookHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(start);
  const last = spreads.length - 1;

  const go = useCallback((target: number) => paper.current?.goTo(Math.max(0, Math.min(last, target))), [last]);
  // The page is kept in the address first, so Back (or the product page's link) reopens the book on it.
  // WordPress > תוכן האתר > קטלוג: a popup over the book, or the product's own page.
  const [popup, setPopup] = useState<string | null>(null);
  const toPage = useCallback((slug: string) => {
    setPopup(null);
    rememberBookPlace(slug);
    router.push(`/products/${slug}`);
  }, [router]);
  const closePopup = useCallback(() => setPopup(null), []);
  const open = useCallback((spread: number) => {
    const slug = spreads[spread]?.slug;
    // A click on the page (not on its buttons and links, see PaperBook) opens the product's own page; in the
    // popup mode it opens the popup over the book instead.
    if (!slug) return;
    if (labels.product_open === "popup") setPopup(slug);
    else toPage(slug);
  }, [labels.product_open, spreads, toPage]);

  // The buttons on the pages of the book in the popup's design: the image large, or the drawing / installation
  // window, read like the popup's (the full product is fetched only then). Kept in a ref so the pages never re-render.
  const [zoom, setZoom] = useState<AlbumSpread | null>(null);
  const [action, setAction] = useState<{ act: "drawing" | "install"; product: Product; labels: ProductLabels } | null>(null);
  const actRef = useRef<(slug: string, act: BookAct) => void>(() => {});
  useEffect(() => {
    actRef.current = (slug, act) => {
      if (act === "zoom") { setZoom(spreads.find((s) => s.slug === slug) ?? null); return; }
      fetch(`/api/product-popup/${encodeURIComponent(slug)}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((d: { product: Product; labels: ProductLabels }) => setAction({ act, product: d.product, labels: d.labels }))
        .catch(() => toPage(slug));
    };
  }, [spreads, toPage]);
  const onAct = useCallback((slug: string, act: BookAct) => actRef.current(slug, act), []);
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setZoom(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [zoom]);

  // Back from a product opened here: the page scrolls back to where the reader was.
  useEffect(() => restoreBookPlace(root.current), []);

  // Warm the neighbouring spreads so a turn never reveals an empty page.
  useEffect(() => {
    for (const spread of [spreads[index + 1], spreads[index - 1]]) {
      if (!spread) continue;
      warm(spread.scene, spread.sceneSrcSet, BOOK_SCENE_SIZES);
      warm(spread.image, spread.imageSrcSet, BOOK_PRODUCT_SIZES);
    }
  }, [index, mobile, spreads]);

  if (!spreads.length) return null;
  const current = spreads[index] ?? spreads[0];
  // The book in the popup's design on a wider screen: one wide page per product (photo 70%, card 30%).
  const wide = labels.product_open === "book" && !mobile && BOOK_WIDE_PAGE;

  return (
    <div ref={root} className="album" data-mobile={mobile}>
      {tools && <CatalogTools spreads={spreads} labels={labels} current={index} onGo={go} part={mobile ? "toc" : "both"} />}
      {/* Remounted when the layout changes: a phone shows single pages, a wider screen the open spread. */}
      <PaperBook key={mobile ? "single" : wide ? "wide" : "spread"} ref={paper} spreads={spreads} labels={labels} start={index} single={mobile} wide={wide} onIndex={setIndex} onOpen={open} onAct={onAct} />
      {mobile ? (
        <>
          <div className="book-cap" aria-live="polite">
            <div className="bfam">{current.familyName}</div>
            <h3>{current.name}</h3>
          </div>
          {tools && <CatalogTools spreads={spreads} labels={labels} current={index} onGo={go} part="jump" />}
          {cta}
        </>
      ) : (
        // design: .book-foot — family and product name at the start, the catalogue button at the end
        <div className="book-foot album-foot">
          <div className="book-cap" aria-live="polite">
            <div className="bfam">{current.familyName}</div>
            <h3>{current.name}</h3>
          </div>
          {wide && (
            // Hebrew book: the left arrow is the next product.
            <div className="album-arrows">
              <button type="button" className="album-nav" onClick={() => go(index - 1)} disabled={index === 0} aria-label="המוצר הקודם"><ChevronRight size={18} /></button>
              <span className="tabular-nums" dir="ltr">{index + 1} / {spreads.length}</span>
              <button type="button" className="album-nav" onClick={() => go(index + 1)} disabled={index === last} aria-label="המוצר הבא"><ChevronLeft size={18} /></button>
            </div>
          )}
          <div className="album-foot-acts">
            {cta}
          </div>
        </div>
      )}
      {popup && <ProductPopup key={popup} slug={popup} onClose={closePopup} onFail={toPage} />}
      {action && <ProductActions key={action.product.slug + action.act} product={action.product} labels={action.labels} open={action.act} onDone={() => setAction(null)} />}
      {zoom && (
        <div className="ppop-zoom" role="dialog" aria-modal="true" aria-label={zoom.name} onClick={() => setZoom(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom.image} alt={zoom.name} />
          <button type="button" className="ppop-close" aria-label="סגירת התמונה"><X className="size-5" /></button>
        </div>
      )}
    </div>
  );
}

type PaperBookHandle = { goTo: (spread: number) => void };

/**
 * The pages, mounted once: page-flip moves these nodes itself, so React must not re-render them.
 * page-flip only turns left to right, so the pages are mounted in reverse and the book opens on its
 * last leaf; a spread is then the product page on the left and its photo on the right.
 * `forward` mounts them in reading order instead, for the phone's mirrored deck.
 */
const Pages = memo(function Pages({ spreads, single, wide = false, labels, onAct, forward = false }: { spreads: AlbumSpread[]; single: boolean; wide?: boolean; labels: AlbumLabels; onAct: (slug: string, act: BookAct) => void; forward?: boolean }) {
  const order = spreads.map((spread, i) => ({ spread, i }));
  if (!forward) order.reverse();
  const pdfLabel = labels.pp_pdf;
  if (labels.product_open === "book") {
    return (
      <>
        {order.flatMap(({ spread, i }) => single ? [
          <div key={`p-${spread.slug}`} className="sp-page" data-density="soft" data-spread={i}>
            {wide
              ? <BookWidePage spread={spread} labels={labels} onAct={onAct} sharp={i < 2} />
              : <BookInfoPage spread={spread} labels={labels} onAct={onAct} sharp={i < 2} phone />}
          </div>,
        ] : [
          // The open spread: the card's page on the left, the photo's page on the right.
          <div key={`p-${spread.slug}`} className="sp-page" data-density="soft" data-spread={i}>
            <BookSpreadPage spread={spread} labels={labels} onAct={onAct} sharp={i < 2} side="left" />
          </div>,
          <div key={`s-${spread.slug}`} className="sp-page" data-density="soft" data-spread={i}>
            <BookSpreadPage spread={spread} labels={labels} onAct={onAct} sharp={i < 2} side="right" />
          </div>,
        ])}
      </>
    );
  }
  return (
    <>
      {order.flatMap(({ spread, i }) => [
        <div key={`p-${spread.slug}`} className="sp-page" data-density="soft" data-spread={i}>
          <ProductPage spread={spread} number={i + 1} total={spreads.length} pdfLabel={pdfLabel} sharp={i < 2} withScene={single} />
        </div>,
        ...(single ? [] : [
          <div key={`s-${spread.slug}`} className="sp-page" data-density="soft" data-spread={i}>
            <ScenePage spread={spread} sharp={i < 2} />
          </div>,
        ]),
      ])}
    </>
  );
});

/**
 * The book on page-flip: a portrait single page on phones, the open spread on wider screens.
 * In portrait, page-flip's backward turn is a poor animation, so a phone gets two stacked decks that
 * only ever turn "next": the reversed deck turns back, and a mirrored deck in reading order turns
 * forward. The one not turning is kept on the same page, hidden.
 */
const PaperBook = forwardRef<PaperBookHandle, {
  spreads: AlbumSpread[]; labels: AlbumLabels; start: number; single: boolean; wide?: boolean; onIndex: (index: number) => void; onOpen: (spread: number) => void; onAct: (slug: string, act: BookAct) => void;
}>(function PaperBook({ spreads, labels, start, single: phone, wide = false, onIndex, onOpen, onAct }, ref) {
  // One page at a time: the phone's portrait page, or the wide page of the book in the popup's design. Both turn
  // on the two stacked decks below, and by our own swipe / drag (page-flip's own drag turns them badly).
  const single = phone || wide;
  const back = useRef<HTMLDivElement>(null);
  const fwd = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);

  // A press on a button or link in a page is for that control: page-flip (listening below) must not take it as
  // the start of a fold or a corner turn. Stopped on the way down, before it reaches page-flip.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const keep = (event: Event) => { if ((event.target as HTMLElement).closest?.(".sp-page a, .sp-page button")) event.stopPropagation(); };
    el.addEventListener("mousedown", keep, true);
    el.addEventListener("touchstart", keep, true);
    return () => {
      el.removeEventListener("mousedown", keep, true);
      el.removeEventListener("touchstart", keep, true);
    };
  }, []);
  // flips[0] is the reversed deck (the only one on wider screens), flips[1] the phone's forward deck.
  const flips = useRef<import("page-flip").PageFlip[]>([]);
  const active = useRef(0);
  // A press that started a fold or a turn is a drag, not a click on the product.
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  // Phone swipes are read here only; page-flip's own swipe detection is switched off (swipeDistance).
  const swipe = useRef<{ x: number; y: number; time: number } | null>(null);
  const current = useRef(start);
  const [ready, setReady] = useState(false);
  const count = spreads.length;
  const last = count - 1;
  const pageOf = useCallback((spread: number, deck: number) => (deck === 1 ? spread : single ? last - spread : 2 * (last - spread)), [last, single]);
  // page-flip runs every animated turn through its click check, and `disableFlipByClick` (kept so a
  // tap opens the product) rejects them all in portrait. Lift it for the instant of a deliberate turn.
  // A turn asked for while the book is busy (a leaf still moving, a corner folded under the mouse, or the book
  // not built yet) waits here and runs as soon as the book is at rest, instead of being dropped.
  const pending = useRef<number | null>(null);
  const turnTo = useCallback((spread: number) => {
    const decks = flips.current;
    const reading = (pf: import("page-flip").PageFlip) => (pf as unknown as { getState(): string }).getState() === "read";
    if (!decks.length || !decks.every(reading)) { pending.current = spread; return; }
    pending.current = null;
    if (spread === current.current) return;
    const deck = decks.length > 1 && spread > current.current ? 1 : 0;
    showDeck([back, fwd], deck);
    active.current = deck;
    const pf = decks[deck];
    const settings = pf.getSettings() as { disableFlipByClick: boolean };
    settings.disableFlipByClick = false;
    try { pf.flip(pageOf(spread, deck)); } finally { settings.disableFlipByClick = true; }
  }, [pageOf]);

  const turnRef = useRef(turnTo);
  useEffect(() => { turnRef.current = turnTo; }, [turnTo]);

  useImperativeHandle(ref, () => ({
    // Mid-turn it waits for the book to come to rest (see `pending`): page-flip drops a flip() issued while a leaf moves.
    goTo: turnTo,
  }), [turnTo]);

  useEffect(() => {
    const els = (single ? [back.current, fwd.current] : [back.current]).filter((el): el is HTMLDivElement => !!el);
    if (!els.length || !count) return;
    let cancelled = false;
    const cleanups: (() => void)[] = [];
    const spreadOf = (page: number, deck: number) => Math.max(0, Math.min(last, deck === 1 ? page : single ? last - page : last - Math.floor(page / 2)));
    void import("page-flip").then(({ PageFlip }) => {
      if (cancelled) return;
      const first = Math.max(0, Math.min(last, start));
      current.current = first;
      flips.current = els.map((el, deck) => {
        const pageEls = Array.from(el.querySelectorAll<HTMLElement>(".sp-page"));
        // page-flip removes the element it was given on destroy(), so it gets a disposable host.
        const host = document.createElement("div");
        el.appendChild(host);
        const pf = new PageFlip(host, {
          // design: each page is 1.24 wide to 1 high (.book .leaf); the wide page is about 2 to 1, as the popup
          width: wide ? 1200 : phone ? 560 : 600,
          height: wide ? 580 : phone ? 780 : 484,
          size: "stretch",
          // page-flip shows one page only when the book is narrower than two minimum pages: the wide page sets a
          // minimum no screen reaches, and the host's matching CSS minimum is lifted right after.
          minWidth: wide ? 100000 : phone ? 240 : 200,
          maxWidth: wide ? 1600 : phone ? 1200 : 1500,
          minHeight: wide ? 290 : phone ? 320 : 140,
          maxHeight: wide ? 774 : phone ? 1640 : 1000,
          showCover: false,
          usePortrait: single,
          drawShadow: true,
          maxShadowOpacity: 0.35,
          flippingTime: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 900,
          // Turning is by dragging the page with the mouse; a click on the page is left for opening the
          // product. Phones turn on a swipe (read below): a drag there would pick page-flip's backward turn.
          useMouseEvents: !single,
          disableFlipByClick: true,
          clickEventForward: true,
          mobileScrollSupport: true,
          // page-flip's swipe would turn a second page right after ours (its backward swipe passes the click check).
          swipeDistance: Number.MAX_SAFE_INTEGER,
          showPageCorners: !single,
          startPage: pageOf(first, deck),
          autoSize: true,
        });
        pf.loadFromHTML(pageEls);
        if (wide) {
          host.style.minWidth = "0";
          pf.update();
        }
        // A click in a page corner (folded on hover) turns the page, as page-flip does by itself even with
        // disableFlipByClick; the turn marks the press as moved, so onClick below does not open the product.
        pf.on("flip", (event) => {
          if (deck !== active.current) return; // the hidden deck being kept in step
          current.current = spreadOf(event.data as number, deck);
          onIndex(current.current);
          flips.current.forEach((other, i) => { if (i !== deck) other.turnToPage(pageOf(current.current, i)); });
        });
        pf.on("changeState", (event) => {
          if (event.data !== "read" && press.current) press.current.moved = true;
          // At rest again: run a turn that was asked for meanwhile (after page-flip finishes its own handler).
          if (event.data === "read" && pending.current !== null) setTimeout(() => { if (pending.current !== null) turnRef.current(pending.current); });
        });
        cleanups.push(() => {
          for (const page of pageEls) {
            page.removeAttribute("style");
            page.classList.remove("stf__item", "--left", "--right", "--simple", "--hard", "--soft");
            el.appendChild(page);
          }
          pf.destroy();
          host.remove();
        });
        return pf;
      });
      active.current = 0;
      showDeck([back, fwd], 0);
      onIndex(first);
      setReady(true);
      if (pending.current !== null) turnRef.current(pending.current);
    });
    return () => {
      cancelled = true;
      cleanups.forEach((fn) => fn());
      flips.current = [];
      setReady(false);
    };
    // Built once per layout; `start` only sets the page it opens on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spreads, single]);

  return (
    <div
      ref={box}
      className={phone ? "album-phone" : wide ? "album-paper album-wide" : labels.product_open === "book" ? "album-paper album-magazine" : "album-paper"}
      dir="ltr"
      role="group"
      tabIndex={0}
      aria-label="קטלוג מדפדף. גררו את הדף או השתמשו בחיצים כדי לדפדף; לחיצה על מוצר פותחת את העמוד שלו"
      style={{ opacity: ready ? 1 : 0 }}
      onKeyDown={(event) => {
        // Hebrew book: the left arrow turns forward.
        if (event.key === "ArrowLeft") { event.preventDefault(); turnTo(Math.min(last, current.current + 1)); }
        if (event.key === "ArrowRight") { event.preventDefault(); turnTo(Math.max(0, current.current - 1)); }
      }}
      onPointerDownCapture={(event) => { press.current = { x: event.clientX, y: event.clientY, moved: false }; }}
      onPointerUp={(event) => {
        // The wide page turns on a sideways mouse drag, read here like the phone's swipe below.
        const p = press.current;
        if (!wide || event.pointerType !== "mouse" || !p) return;
        const dx = event.clientX - p.x;
        const dy = event.clientY - p.y;
        if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        p.moved = true;
        const target = Math.max(0, Math.min(last, current.current + (dx > 0 ? 1 : -1)));
        if (target !== current.current) turnTo(target);
      }}
      onTouchStart={(event) => {
        const t = event.touches[0];
        swipe.current = event.touches.length === 1 && t ? { x: t.clientX, y: t.clientY, time: Date.now() } : null;
      }}
      onTouchEnd={(event) => {
        const s = swipe.current;
        const t = event.changedTouches[0];
        swipe.current = null;
        if (!s || !t) return;
        const dx = t.clientX - s.x;
        const dy = t.clientY - s.y;
        // A clear sideways swipe; a mostly vertical one is the page scrolling.
        if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5 || Date.now() - s.time > 800) return;
        // Hebrew book: a swipe from left to right turns forward.
        const target = Math.max(0, Math.min(last, current.current + (dx > 0 ? 1 : -1)));
        if (target !== current.current) turnTo(target);
      }}
      onClick={(event) => {
        const p = press.current;
        press.current = null;
        if (!p || p.moved || Math.hypot(event.clientX - p.x, event.clientY - p.y) > 6) return;
        if ((event.target as HTMLElement).closest("a,button")) return;
        // Not mid-turn (a corner click has just started one): the open spread is only settled once the leaf has landed.
        const still = (pf: import("page-flip").PageFlip) => ["read", "fold_corner"].includes((pf as unknown as { getState(): string }).getState());
        if (!flips.current.every(still)) return;
        // The open spread, not the page under the pointer: a folded corner shows the next page underneath, and
        // page-flip lays its fold shadows (.stf__block) over the pages, so a click on them opens the product too.
        if ((event.target as HTMLElement).closest("[data-spread], .stf__block")) onOpen(current.current);
      }}
    >
      {single ? (
        <div className="album-decks">
          <div ref={back}><Pages spreads={spreads} labels={labels} onAct={onAct} single wide={wide} /></div>
          <div ref={fwd} className="album-mirror"><Pages spreads={spreads} labels={labels} onAct={onAct} single wide={wide} forward /></div>
        </div>
      ) : (
        <div ref={back}><Pages spreads={spreads} labels={labels} onAct={onAct} single={false} /></div>
      )}
    </div>
  );
});

/** Shows one of the phone's two stacked decks and hides the other. */
function showDeck(decks: React.RefObject<HTMLDivElement | null>[], visible: number) {
  decks.forEach((deck, i) => { if (deck.current) deck.current.style.visibility = i === visible ? "" : "hidden"; });
}

/** `sharp` loads the photos of the first pages eagerly; the rest load as they are reached. The browser
 * picks each photo's copy from the srcset by its shown size and the screen's pixel density. */
function ScenePage({ spread, sharp = false }: { spread: AlbumSpread; sharp?: boolean }) {
  const onError = useOriginalOnError();
  return (
    <span className="album-face album-scene">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={spread.scene} srcSet={spread.sceneSrcSet} sizes={BOOK_SCENE_SIZES} alt="" loading={sharp ? "eager" : "lazy"} onError={onError} />
      <span className="album-scene-copy">
        <span className="album-scene-family">{spread.familyName}</span>
        <span className="album-scene-name">{spread.name}</span>
      </span>
    </span>
  );
}

/** `withScene` puts the atmosphere photo above the product, for the phone's single pages. */
function ProductPage({ spread, number, total, pdfLabel, sharp = false, withScene = false }: { spread: AlbumSpread; number: number; total: number; pdfLabel: string; sharp?: boolean; withScene?: boolean }) {
  const onError = useOriginalOnError();
  const detail = spread.materials.slice(0, 2).join(" · ") || spread.sizes[0];
  return (
    <span className="album-face">
      {withScene && (
        <span className="album-phone-scene">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={spread.scene} srcSet={spread.sceneSrcSet} sizes={BOOK_SCENE_SIZES} alt="" loading={sharp ? "eager" : "lazy"} onError={onError} />
        </span>
      )}
      <span className="album-product">
      <span className="album-product-top">
        <span className="album-product-brand" dir="ltr"><Lg /></span>
        <span className="tabular-nums" dir="ltr">{String(total).padStart(2, "0")} / {String(number).padStart(2, "0")}</span>
      </span>
      <span className="album-product-main">
        <span className="album-product-image">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={spread.image} srcSet={spread.imageSrcSet} sizes={BOOK_PRODUCT_SIZES} alt={spread.name} loading={sharp ? "eager" : "lazy"} onError={onError} />
          <a
            href={`/products/${spread.slug}/sheet?download=1`}
            target="_blank"
            rel="noopener"
            className="album-product-pdf"
            onClick={(event) => event.stopPropagation()}
          >
            <Download size={15} aria-hidden="true" /> {pdfLabel}
          </a>
        </span>
        <span className="album-product-copy">
          <span className="album-product-name">{spread.name}</span>
          <span className="album-product-dash" />
          <span className="album-product-desc">{spread.description}</span>
          {detail && <span className="album-product-detail">{detail}</span>}
        </span>
      </span>
      <span className="album-product-foot">
        <span dir="ltr">{spread.familyNameEn}</span>
        <span className="album-product-brand" dir="ltr"><Lg /></span>
      </span>
    </span></span>
  );
}
