"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import HeaderSearch from "@/components/HeaderSearch";
import { hasPhotoHero } from "@/lib/design";
import type { SearchableProduct } from "@/lib/product-search";
import type { Link as NavLink } from "@/lib/types";

/** Phones: the search lives in the menu (☰) instead of the header bar, where it was too narrow to read. */
const PHONE = "(max-width:820px)";
const subscribePhone = (notify: () => void) => {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

/** The menu and both logos come from WordPress > תוכן האתר > כללי. */
export default function Header({
  links,
  fromMenu = false,
  logoDark,
  logoLight,
  logoAlt,
  products,
  searchLabels,
}: {
  links: NavLink[];
  /** The links come from the WordPress menu: shown exactly as set there, nothing added. */
  fromMenu?: boolean;
  logoDark: string;
  logoLight: string;
  logoAlt: string;
  products: SearchableProduct[];
  searchLabels: { search: string; none: string; more: string };
}) {
  // An ISR regeneration of the home page renders with the pathname "/index"; React keeps that server class after hydration.
  const raw = usePathname();
  const path = raw === "/index" ? "/" : raw;
  // The phone menu belongs to the page it was opened on, so it closes on navigation.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  // Like the menu, the search belongs to the page it was opened on: a new page closes it.
  const [searchOn, setSearchOn] = useState<string | null>(null);
  const searchOpen = searchOn === path;
  const phone = useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE).matches, () => false);
  const [scrolled, setScrolled] = useState(false);
  const photo = hasPhotoHero(path);
  // The bar is light everywhere except the contact page, where it is dark.
  const dark = path.startsWith("/contact");

  useEffect(() => {
    // The header is pinned and turns solid once the page scrolls (design: .hdr.scrolled).
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  // The WordPress menu (מראה ← תפריטים) is shown as set there. The old settings field gets home (first) and the catalog
  // (before the contact link) added when it leaves them out.
  const withCatalog = links.some((n) => n.href === "/catalog") ? links : (() => {
    const at = links.findIndex((n) => n.href === "/contact");
    const item = { label: "קטלוג", href: "/catalog" };
    return at < 0 ? [...links, item] : [...links.slice(0, at), item, ...links.slice(at)];
  })();
  const nav = fromMenu ? links : withCatalog.some((n) => n.href === "/") ? withCatalog : [{ label: "דף הבית", href: "/" }, ...withCatalog];

  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const cls = [
    "hdr",
    dark ? "dark" : "",
    scrolled ? (dark ? "on-photo" : "") : photo ? "on-photo" : "",
    scrolled ? "scrolled" : "",
    open ? "open" : "",
    searchOpen ? "search-open" : "",
  ].filter(Boolean).join(" ");

  // On a wider screen, focusing the header's search field closes the menu; on a phone the field is in the menu, which
  // stays open under the results (a pick opens another page, and the menu closes with it).
  const onSearch = useCallback((next: boolean) => {
    setSearchOn(next ? path : null);
    if (next && !phone) setOpenOn(null);
  }, [phone, path]);
  const search = <HeaderSearch products={products} labels={searchLabels} open={searchOpen} onOpenChange={onSearch} />;

  return (
    <header data-section="header" className={cls} id="hdr">
      <div className="wrap">
        <div className="hdr-brand">
          <Link href="/" className="logo">
            {/* eslint-disable @next/next/no-img-element */}
            <img className="ld" src={logoDark} alt={logoAlt} />
            <img className="lw" src={logoLight} alt={logoAlt} />
            {/* eslint-enable @next/next/no-img-element */}
          </Link>
          {!phone && search}
        </div>
        <nav aria-label="ניווט ראשי" id="mainnav">
          {phone && search}
          {nav.map((n) => (
            <Link key={n.href + n.label} href={n.href} aria-current={active(n.href) ? "page" : undefined}>{n.label}</Link>
          ))}
        </nav>
        <button className="burger" aria-label="תפריט" aria-expanded={open} aria-controls="mainnav" onClick={() => { setSearchOn(null); setOpenOn(open ? null : path); }}>
          <span /><span /><span />
        </button>
      </div>
    </header>
  );
}
