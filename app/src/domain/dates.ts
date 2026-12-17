// Dates are stored as ISO 'YYYY-MM-DD' and shown in Swedish. The race lives in Swedish time.

const TIME_ZONE = "Europe/Stockholm";

/** Today's calendar date in Sweden as 'YYYY-MM-DD'. */
export function swedishToday(now: Date = new Date()): string {
  // sv-SE formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function parseIsoDate(iso: string): Date {
  // Noon UTC avoids any date shift when formatting in Swedish time.
  return new Date(`${iso}T12:00:00Z`);
}

/** '2026-12-26' -> '26 december 2026' */
export function formatSwedishDate(iso: string): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parseIsoDate(iso));
}

/** '2026-12-26','2026-12-31' -> '26–31 december 2026' (collapses shared month/year). */
export function formatSwedishDateRange(startIso: string, endIso: string): string {
  if (startIso === endIso) return formatSwedishDate(startIso);
  const [sy, sm] = startIso.split("-");
  const [ey, em] = endIso.split("-");
  const startDay = Number(startIso.slice(8, 10));
  if (sy === ey && sm === em) return `${startDay}–${formatSwedishDate(endIso)}`;
  if (sy === ey) {
    const startNoYear = new Intl.DateTimeFormat("sv-SE", {
      timeZone: TIME_ZONE,
      day: "numeric",
      month: "long",
    }).format(parseIsoDate(startIso));
    return `${startNoYear} – ${formatSwedishDate(endIso)}`;
  }
  return `${formatSwedishDate(startIso)} – ${formatSwedishDate(endIso)}`;
}
