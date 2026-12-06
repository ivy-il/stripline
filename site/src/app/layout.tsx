import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SheetDownloader from "@/components/products/SheetDownloader";
import { getFamilies, getProducts, getSettings } from "@/lib/wp";

/**
 * Google Tag Manager, on the live site only (Vercel production): preview deployments and local work send nothing.
 * The tags themselves are managed in Tag Manager. The site changes pages without a full reload, so a tag that should
 * count every page needs the "History Change" trigger there, besides "All Pages".
 */
const GTM_ID = "GTM-WZG4NDJK";
const gtm = process.env.VERCEL_ENV === "production";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    title: { default: [s.site_name, s.seo_suffix].filter(Boolean).join(" | "), template: `%s | ${s.site_name}` },
    description: s.seo_home_desc || s.hero_title.replace(/\n/g, " ").replace(/\*\*/g, ""),
    // Set SITE_NOINDEX=1 while the site lives on a temporary preview domain.
    robots: process.env.SITE_NOINDEX === "1" ? { index: false, follow: false } : undefined,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [settings, products, families] = await Promise.all([getSettings(), getProducts(), getFamilies()]);
  const familyNames = Object.fromEntries(families.map((f) => [f.slug, f.name_he]));
  const searchIndex = products.map((p) => ({
    slug: p.slug,
    code: p.code,
    name: p.name_he,
    family: p.family,
    familyName: familyNames[p.family] ?? "",
    nameEn: p.name,
    codes: p.codes,
    image: p.image,
  }));

  return (
    <html lang="he" dir="rtl">
      <body>
        {gtm && (
          <>
            <Script id="gtm" strategy="afterInteractive">
              {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`}
            </Script>
            <noscript>
              <iframe src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`} height="0" width="0" style={{ display: "none", visibility: "hidden" }} title="Google Tag Manager" />
            </noscript>
          </>
        )}
        <Header
          links={settings.nav_links}
          fromMenu={settings.nav_from_menu === true}
          logoDark={settings.logo_dark}
          logoLight={settings.logo_light}
          logoAlt={`${settings.site_name} ${settings.site_tagline}`}
          products={searchIndex}
          searchLabels={{
            search: settings.products_search,
            none: settings.products_none,
            more: settings.products_more,
          }}
        />
        <main>{children}</main>
        <Footer settings={settings} />
        <SheetDownloader />
      </body>
    </html>
  );
}
