/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import Arrow from "@/components/design/Arrow";
import { productImage } from "@/lib/design";
import { backdropClass } from "@/lib/grey-backdrop";
import type { Product } from "@/lib/types";

/**
 * A product tile in the products grid: photo, name, a summary of up to three lines and "read more". The name's link
 * stretches over the whole card, so the whole card opens the product. The PDF sheet download is a separate action
 * on the photo (desktop hover), since one link cannot be nested inside another.
 */
export default function ProductCard({ product: p, more, compact = false }: { product: Product; more: string; compact?: boolean }) {
  const image = productImage(p);
  // Compact (related products): the photo and the name only; with no photo, just the name as a link.
  if (compact) {
    return (
      <div className={`pc pc-compact${image ? "" : " pc-noimg"}`}>
        {image ? <div className="ph"><img src={image} alt="" loading="lazy" className={backdropClass(image)} /></div> : null}
        <h3><Link className="pc-link" href={`/products/${p.slug}`}>{p.name_he}</Link></h3>
      </div>
    );
  }
  return (
    <div className="pc">
      <div className="ph">
        <img src={productImage(p)} alt="" loading="lazy" className={backdropClass(productImage(p))} />
        <span className="pc-acts">
          <a className="pdf" href={`/products/${p.slug}/sheet?download=1`} target="_blank" rel="noopener" aria-label={`הורדת דף מוצר PDF: ${p.name_he}`}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 20h16" /></svg>PDF
          </a>
        </span>
      </div>
      <h3><Link className="pc-link" href={`/products/${p.slug}`}>{p.name_he}</Link></h3>
      <p className="pc-sum">{p.short_he}</p>
      <span className="pc-more" aria-hidden="true">{more}<Arrow size={18} /></span>
    </div>
  );
}
