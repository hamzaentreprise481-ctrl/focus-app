import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MarketingShell } from "./(marketing)/_components/marketing-shell";
import styles from "./(marketing)/page.module.css";

export const metadata = {
  title: "Page introuvable · FOCUS",
};

export default function NotFound() {
  return (
    <MarketingShell>
      <section className={`${styles.pageHero} ${styles.notFoundHero}`}>
        <div className={styles.narrow}>
          <p className={styles.sectionLabel}>ERREUR 404</p>
          <h1>Page introuvable</h1>
          <p className={styles.pageLead}>
            Ce lien n’existe plus ou son adresse est incorrecte.
          </p>
          <div className={styles.heroActions}>
            <Link href="/" className={styles.primaryButton}>
              Retour à l’accueil <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link href="/#espaces" className={styles.secondaryButton}>
              Choisir mon espace
            </Link>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
