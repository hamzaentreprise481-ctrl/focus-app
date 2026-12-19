export type RecoverySpace = "teacher" | "student" | "director" | "unknown";

const SPACES: Record<
  RecoverySpace,
  { label: string; loginHref: string; loginLabel: string; emailLabel: string }
> = {
  teacher: {
    label: "FOCUS Teacher",
    loginHref: "/connexion",
    loginLabel: "Retour à la connexion",
    emailLabel: "Adresse e-mail professionnelle",
  },
  student: {
    label: "FOCUS Student",
    loginHref: "/connexion-eleve",
    loginLabel: "Retour à la connexion",
    emailLabel: "Adresse e-mail",
  },
  director: {
    label: "FOCUS Direction",
    loginHref: "/connexion-direction",
    loginLabel: "Retour à la connexion",
    emailLabel: "Adresse e-mail professionnelle",
  },
  unknown: {
    label: "FOCUS",
    loginHref: "/#espaces",
    loginLabel: "Choisir mon espace",
    emailLabel: "Adresse e-mail",
  },
};

/**
 * Only the three known spaces; anything else stays on the teacher recovery
 * page, except after an expired link: the e-mail does not say whose space it
 * was for, so the page names none and offers the choice.
 */
export function recoverySpace(value: unknown, expiredLink = false): RecoverySpace {
  if (value === "eleve" || value === "student") return "student";
  if (value === "direction" || value === "director") return "director";
  return expiredLink ? "unknown" : "teacher";
}

export function recoverySpaceCopy(space: RecoverySpace) {
  return SPACES[space];
}
