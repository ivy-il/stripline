"use client";

import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import CatalogTools from "./CatalogTools";
import ProductPopup from "@/components/products/ProductPopup";
import ProductActions from "@/components/products/ProductActions";
import type { BookAct } from "./BookPopupPages";
import { PhoneLeafPage, SpreadLeafPage } from "./CatalogPages";
import type { ProductLabels } from "@/lib/product-labels";
import type { Product } from "@/lib/types";
import { BOOK_PRODUCT_SIZES, BOOK_SCENE_SIZES } from "@/lib/media-sizes";
import { rememberBookPlace, restoreBookPlace } from "@/lib/book-place";
import type { AlbumLabels, AlbumSpread } from "@/lib/album";
import { buildLeaves, leafPages, openingLeaf, type BookMode, type Leaf } from "@/lib/book-leaves";

/** One portrait page at a time: phones, and tablets (or narrow windows) held upright (rejects doc, section 4). */
const MOBILE = "(max-width: 767px), (orientation: portrait) and (max-width: 1100px)";
const subscribeMobile = (notify: () => void) => {
  const query = window.matchMedia(MOBILE);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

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
  const mode: BookMode = mobile ? "single" : "spread";
  const leaves = useMemo(() => buildLeaves(spreads, mode), [spreads, mode]);
  const router = useRouter();
  const paper = useRef<PaperBookHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  // The open leaf, kept as the product and which of its leaves, so a change of layout (phone <-> spread) reopens
  // the book on the same product.
  const [place, setPlace] = useState<{ product: number; part: number }>({ product: start, part: 0 });
  const index = useMemo(() => {
    const first = openingLeaf(leaves, place.product);
    const own = leaves.filter((l) => l.product === place.product).length;
    return Math.min(first + Math.min(place.part, Math.max(0, own - 1)), leaves.length - 1);
  }, [leaves, place]);
  const onIndex = useCallback((i: number) => {
    const leaf = leaves[i];
    if (!leaf) return;
    setPlace({ product: leaf.product, part: i - openingLeaf(leaves, leaf.product) });
  }, [leaves]);
  const last = leaves.length - 1;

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
  const open = useCallback((leaf: number) => {
    const slug = leaves[leaf]?.spread.slug;
    // A click on the page (not on its buttons and links, see PaperBook) opens the product's own page; in the
    // popup mode it opens the popup over the book instead.
    if (!slug) return;
    if (labels.product_open === "popup") setPopup(slug);
    else toPage(slug);
  }, [labels.product_open, leaves, toPage]);

  // The buttons on the pages: the image large, or the drawing / installation window (the full product is
  // fetched only then). Kept in a ref so the pages never re-render.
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

  // Warm the neighbouring leaves so a turn never reveals an empty page.
  useEffect(() => {
    for (const leaf of [leaves[index + 1], leaves[index - 1]]) {
      if (!leaf) continue;
      warm(leaf.spread.scene, leaf.spread.sceneSrcSet, BOOK_SCENE_SIZES);
      warm(leaf.spread.image, leaf.spread.imageSrcSet, BOOK_PRODUCT_SIZES);
    }
  }, [index, leaves]);

  if (!leaves.length) return null;
  const current = leaves[index] ?? leaves[0];

  return (
    <div ref={root} className="album" data-mobile={mobile}>
      {/* One navigation row attached to the book: the contents, the arrows and (on a wider screen) "go to page". */}
      <CatalogTools leaves={leaves} mode={mode} labels={labels} current={index} onGo={go} tools={tools} />
      {/* Remounted when the layout changes: a phone shows single pages, a wider screen the open spread. */}
      <PaperBook key={mode} ref={paper} leaves={leaves} labels={labels} start={index} single={mobile} onIndex={onIndex} onOpen={open} onAct={onAct} />
      {/* One page at a time (phones): no "browse the catalogue" button under the book. The page gets the room, and a
          tap on the page already opens the product (client, December 2026). */}
      {mobile ? null : (
        // design: .book-foot — family and product name at the start, the catalogue button at the end
        <div className="book-foot album-foot">
          <div className="book-cap" aria-live="polite">
            <div className="bfam">{current.spread.familyName}</div>
            <h3>{current.spread.name}</h3>
          </div>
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
 * last leaf; a spread is then its left page and its right page (the right page is read first).
 * `forward` mounts them in reading order instead, for the phone's mirrored deck.
 */
const Pages = memo(function Pages({ leaves, single, labels, onAct, forward = false }: { leaves: Leaf[]; single: boolean; labels: AlbumLabels; onAct: (slug: string, act: BookAct) => void; forward?: boolean }) {
  const mode: BookMode = single ? "single" : "spread";
  const order = leaves.map((leaf, i) => ({ leaf, i }));
  if (!forward) order.reverse();
  return (
    <>
      {order.flatMap(({ leaf, i }) => {
        const pages = leafPages(i, mode);
        const key = `${leaf.spread.slug}-${leaf.kind}-${i}`;
        return single ? [
          <div key={key} className="sp-page" data-density="soft" data-spread={i}>
            <PhoneLeafPage leaf={leaf} labels={labels} onAct={onAct} sharp={i < 3} pages={pages} />
          </div>,
        ] : [
          <div key={`${key}-l`} className="sp-page" data-density="soft" data-spread={i}>
            <SpreadLeafPage leaf={leaf} labels={labels} onAct={onAct} sharp={i < 3} pages={pages} side="left" />
          </div>,
          <div key={`${key}-r`} className="sp-page" data-density="soft" data-spread={i}>
            <SpreadLeafPage leaf={leaf} labels={labels} onAct={onAct} sharp={i < 3} pages={pages} side="right" />
          </div>,
        ];
      })}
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
  leaves: Leaf[]; labels: AlbumLabels; start: number; single: boolean; onIndex: (index: number) => void; onOpen: (leaf: number) => void; onAct: (slug: string, act: BookAct) => void;
}>(function PaperBook({ leaves, labels, start, single, onIndex, onOpen, onAct }, ref) {
  // One page at a time on a phone: it turns on the two stacked decks below, and by our own swipe
  // (page-flip's own drag turns it badly).
  const phone = single;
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
  const count = leaves.length;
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
      const size = phone ? phoneSize(box.current) : { width: 600, height: 484 };
      flips.current = els.map((el, deck) => {
        const pageEls = Array.from(el.querySelectorAll<HTMLElement>(".sp-page"));
        // page-flip removes the element it was given on destroy(), so it gets a disposable host.
        const host = document.createElement("div");
        el.appendChild(host);
        const pf = new PageFlip(host, {
          // design: each page of the spread is 1.24 wide to 1 high (.book .leaf); the phone's page fills the screen
          // under the header and the navigation row (phoneSize).
          width: size.width,
          height: size.height,
          size: "stretch",
          // page-flip shows one page only when the book is narrower than two minimum pages: a single page sets a
          // minimum no screen reaches (so a portrait tablet also gets one page), and the host's matching CSS minimum
          // is lifted right after.
          minWidth: phone ? 100000 : 200,
          maxWidth: phone ? 1200 : 1500,
          minHeight: phone ? 285 : 140,
          maxHeight: phone ? 1424 : 1000,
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
        if (phone) {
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
  }, [leaves, single]);

  return (
    <div
      ref={box}
      className={phone ? "album-phone album-phone-cb" : "album-paper album-magazine"}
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
          <div ref={back}><Pages leaves={leaves} labels={labels} onAct={onAct} single /></div>
          <div ref={fwd} className="album-mirror"><Pages leaves={leaves} labels={labels} onAct={onAct} single forward /></div>
        </div>
      ) : (
        <div ref={back}><Pages leaves={leaves} labels={labels} onAct={onAct} single={false} /></div>
      )}
    </div>
  );
});

/**
 * The phone's page: the full width of the book and the height left on the screen under the site's header and the
 * book's navigation row, like a printed catalogue opened on the phone (the client's reference, December 2026).
 * Kept between 1.15 and 1.9 times the width, so a short landscape screen or a very tall one stays a page.
 */
function phoneSize(box: HTMLElement | null): { width: number; height: number } {
  const width = box?.clientWidth || window.innerWidth - 16;
  // With the navigation row just under the site's header, the page should reach the bottom of the screen.
  const header = document.querySelector("header")?.getBoundingClientRect().height ?? 56;
  const tools = box?.parentElement?.querySelector<HTMLElement>(".book-tools");
  const above = box && tools ? box.getBoundingClientRect().top - tools.getBoundingClientRect().top : 64;
  const room = window.innerHeight - header - above - 28;
  return { width: Math.round(width), height: Math.round(Math.min(Math.max(room, width * 1.15), width * 1.9)) };
}

/** Shows one of the phone's two stacked decks and hides the other. */
function showDeck(decks: React.RefObject<HTMLDivElement | null>[], visible: number) {
  decks.forEach((deck, i) => { if (deck.current) deck.current.style.visibility = i === visible ? "" : "hidden"; });
}
