"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import styles from "../page.module.css";
import { isCurrentPath, siteLinks } from "./site-links";

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <header className={styles.header}>
      <div className={`${styles.container} ${styles.headerBar}`}>
        <Link href="/" className={styles.brand} aria-label="FOCUS, accueil">
          <span className={styles.mark} aria-hidden="true">
            F
          </span>
          FOCUS
        </Link>
        {/* The toggle precedes the list it controls, so the opened links follow it in keyboard order. */}
        <button
          ref={buttonRef}
          type="button"
          className={styles.menuButton}
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? (
            <X size={22} aria-hidden="true" />
          ) : (
            <Menu size={22} aria-hidden="true" />
          )}
          <span className={styles.visuallyHidden}>Menu</span>
        </button>
        <nav aria-label="Navigation du site" className={styles.siteNav}>
          <ul id={menuId} className={styles.navList} data-open={open}>
            {siteLinks.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={isCurrentPath(pathname, href) ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Link href="/#espaces" className={`${styles.smallButton} ${styles.headerCta}`}>
          Choisir mon espace
        </Link>
      </div>
    </header>
  );
}
