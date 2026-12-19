// Public navigation of the marketing site. Only existing pages are listed:
// add a link here when its page exists, never before.
export const siteLinks = [
  { href: "/enseignants", label: "FOCUS Teacher" },
  { href: "/decouvrir", label: "Découvrir" },
  { href: "/fonctionnement", label: "Fonctionnement" },
  { href: "/confiance", label: "Confiance" },
  { href: "/abonnements", label: "Abonnements" },
  { href: "/questions", label: "Questions" },
] as const;

export const spaceLinks = [
  { href: "/connexion", label: "Espace professeur" },
  { href: "/connexion-eleve", label: "Espace élève" },
  { href: "/connexion-direction", label: "Espace direction" },
] as const;

export function isCurrentPath(pathname: string | null, href: string) {
  if (!pathname) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}
