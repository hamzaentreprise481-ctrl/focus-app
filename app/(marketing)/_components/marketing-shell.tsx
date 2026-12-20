import Link from "next/link";
import styles from "../page.module.css";
import { SiteHeader } from "./site-header";
import { siteLinks, spaceLinks } from "./site-links";

const resourceHrefs = new Set<string>(["/confiance", "/questions"]);
const footerGroups = [
  { title: "Produit", links: siteLinks.filter(({ href }) => !resourceHrefs.has(href)) },
  { title: "Ressources", links: siteLinks.filter(({ href }) => resourceHrefs.has(href)) },
  { title: "Espaces", links: spaceLinks },
];

// Shared chrome of the public site, also used by the global 404 page.
export function MarketingShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.marketing}>
      <a href="#main-content" className="skip-link">
        Aller au contenu
      </a>
      <SiteHeader />
      <main id="main-content">{children}</main>
      <footer className={styles.footer}>
        <div className={`${styles.container} ${styles.footerGrid}`}>
          <div className={styles.footerBrand}>
            <Link href="/" className={styles.brand} aria-label="FOCUS, accueil">
              <span className={styles.mark} aria-hidden="true">
                F
              </span>
              FOCUS
            </Link>
            <p>Des preuves visibles. Un professeur décisionnaire.</p>
          </div>
          <nav aria-label="Pied de page" className={styles.footerNav}>
            {footerGroups.map((group) => (
              <div key={group.title}>
                <p className={styles.footerTitle}>{group.title}</p>
                <ul>
                  {group.links.map(({ href, label }) => (
                    <li key={href}>
                      <Link href={href}>{label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className={`${styles.container} ${styles.footerBottom}`}>
          <span>© 2026 FOCUS</span>
        </div>
      </footer>
    </div>
  );
}
