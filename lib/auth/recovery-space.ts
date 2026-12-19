export type RecoverySpace = "teacher" | "student" | "director";

const SPACES: Record<
  RecoverySpace,
  { label: string; loginHref: string; emailLabel: string }
> = {
  teacher: {
    label: "FOCUS Teacher",
    loginHref: "/connexion",
    emailLabel: "Adresse e-mail professionnelle",
  },
  student: {
    label: "FOCUS Student",
    loginHref: "/connexion-eleve",
    emailLabel: "Adresse e-mail",
  },
  director: {
    label: "FOCUS Direction",
    loginHref: "/connexion-direction",
    emailLabel: "Adresse e-mail professionnelle",
  },
};

/** Only the three known spaces; anything else stays on the teacher recovery page. */
export function recoverySpace(value: unknown): RecoverySpace {
  if (value === "eleve" || value === "student") return "student";
  if (value === "direction" || value === "director") return "director";
  return "teacher";
}

export function recoverySpaceCopy(space: RecoverySpace) {
  return SPACES[space];
}
