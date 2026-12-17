import { formatSwedishDateRange, swedishToday } from "./dates";

export type EventStatus = "draft" | "open" | "closed";
export type EventKind = "race" | "historical";
export type DatePrecision = "day" | "month" | "season" | "year" | "approximate";

export interface RaceEvent {
  id: string;
  slug: string;
  title: string;
  kind: EventKind;
  year: number;
  description: string;
  startsOn: string;
  endsOn: string;
  datePrecision: DatePrecision;
  /** Text to show instead of the formatted range, for fuzzy dates ("Omkring 1879"). */
  dateLabel: string | null;
  status: EventStatus;
}

export interface RaceClass {
  id: string;
  code: string;
  label: string;
  description: string;
}

/**
 * Registration is open when the event's status is 'open' and the Swedish calendar date
 * is on or before the last race day (approved default: registration opens when seeded
 * and closes automatically after ends_on, Swedish time). 'closed' is a manual override.
 */
export function isRegistrationOpen(event: RaceEvent, now: Date = new Date()): boolean {
  return event.kind === "race" && event.status === "open" && swedishToday(now) <= event.endsOn;
}

/** Whether the event is publicly visible (drafts are hidden). */
export function isPublic(event: RaceEvent): boolean {
  return event.status !== "draft";
}

/** The date as shown to visitors: the stored label for fuzzy dates, else a Swedish range. */
export function formatEventDate(event: RaceEvent): string {
  return event.dateLabel ?? formatSwedishDateRange(event.startsOn, event.endsOn);
}
