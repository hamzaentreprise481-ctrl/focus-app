import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** A student's record, in the class it is opened from (a pupil can be
 *  enrolled in several of the teacher's classes). */
export function studentPath(studentId: string, classId?: string, hash = ""): string {
  return `/app/eleves/${studentId}${classId ? `?classe=${encodeURIComponent(classId)}` : ""}${hash}`;
}

/** French count with its noun: 0 and 1 take the singular, as in « 0 copie
 *  saisie », « 1 copie saisie », « 2 copies saisies ». */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count > 1 ? many : one}`;
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("fr-FR", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatDateShort(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("fr-FR", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  });
}

export function formatScore(score: number): string {
  return score.toLocaleString("fr-FR", {
    minimumFractionDigits: score % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 1,
  });
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
