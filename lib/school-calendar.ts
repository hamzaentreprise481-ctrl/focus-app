/** Today's date on the French school calendar, as YYYY-MM-DD. */
export function todayInFrance(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(now);
}
