import type { Metadata } from "next";
import Link from "next/link";
import { Rich } from "@/components/design/Rich";
import { WhatsAppIcon } from "@/components/design/Arrow";
import { bannerFocusClass } from "@/lib/banner-focus";
import { getProjects, getSettings } from "@/lib/wp";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return { title: s.projects_title, description: s.seo_projects_desc };
}

/**
 * Two projects a row (rejects doc, section 8): the wide card twice the narrow one, wide on the right in the first row
 * and on the left in the next, and so on in the order set in WordPress.
 */
const tile = (i: number) => (i % 4 === 0 || i % 4 === 3 ? "wide" : "narrow");

/* eslint-disable @next/next/no-img-element */
export default async function ProjectsPage() {
  const [projects, s] = await Promise.all([getProjects(), getSettings()]);
  const agents = s.solutions_agents.filter((a) => a.whatsapp);
  return (
    <div id="p-projects">
      <div data-section="projects-hero" className="phero">
        {s.projects_image && <img src={s.projects_image} alt="" className={bannerFocusClass(s.projects_image)} />}
        <div className="wrap"><h1>{s.projects_title}</h1></div>
      </div>
      <div data-section="projects-list" className="wrap fam-body">
        {projects.length === 0 && s.projects_empty && <p className="fam-lead">{s.projects_empty}</p>}
        <div className="pmosaic ppairs">
          {projects.map((p, i) => (
            <Link key={p.slug} className={`pjm pjm-${tile(i)}`} href={`/projects/${p.slug}`}>
              <span className="pjm-ph"><img src={p.image} alt={p.title} loading={i < 2 ? "eager" : "lazy"} /></span>
              <span className="pjm-t"><b>{p.title}</b>{p.location?.trim() && !p.title.includes(p.location.trim()) && <span>{p.location}</span>}</span>
            </Link>
          ))}
        </div>
      </div>
      <div data-section="projects-cta" className="cta">
        <div className="wrap">
          <h2><Rich text={s.projects_cta_title} /></h2>
          <div>
            {/* Section 9: the sales agents' WhatsApp instead of the general contact link (the link stays without agents). */}
            {agents.length > 0 ? (
              <>
                <p>{s.projects_agents_text}</p>
                <div className="acts">
                  {agents.map((a) => (
                    <a key={a.name} className="btn sand" href={`https://wa.me/${a.whatsapp}`} target="_blank" rel="noopener"><WhatsAppIcon /> <span>וואטסאפ ל{a.name}</span></a>
                  ))}
                </div>
              </>
            ) : (
              <>
                {s.projects_cta_text && <p>{s.projects_cta_text}</p>}
                <div className="acts">
                  {s.projects_cta_links.map((l) => <Link key={l.href + l.label} className="btn light" href={l.href}>{l.label}</Link>)}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
