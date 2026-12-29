// Results (spec stage 5): a participant reports their own finish ("målgång") through the
// private link. The finishing time is optional and self-reported; nobody checks it.
import { swedishToday } from "./dates";

export type RacePhase = "before" | "racing" | "after";

/** Where the race is in Swedish time: before the first day, during it, or after the last day. */
export function racePhase(startsOn: string, endsOn: string, now: Date = new Date()): RacePhase {
  const today = swedishToday(now);
  if (today < startsOn) return "before";
  if (today <= endsOn) return "racing";
  return "after";
}

/** A finish can be reported from the first race day on, also after the race (late report). */
export const canReportFinish = (phase: RacePhase) => phase !== "before";

/**
 * The diploma exists once the participant has finished, or when the race is over: whoever
 * never got up gets a diploma saying they are still in the race ("Pågående", docs/01).
 */
export const diplomaAvailable = (finished: boolean, phase: RacePhase) =>
  finished || phase === "after";

export const HOURS_MAX = 999;

export interface FinishInput {
  hours: string;
  minutes: string;
}

export type FinishValidation =
  { ok: true; durationSeconds: number | null } | { ok: false; error: string };

/**
 * Validates the optional finishing time. Both fields empty means "no time given".
 * One empty field counts as 0. Digits only: hours 0–999, minutes 0–59.
 */
export function validateFinish(input: FinishInput): FinishValidation {
  const hours = input.hours.trim();
  const minutes = input.minutes.trim();
  if (hours === "" && minutes === "") return { ok: true, durationSeconds: null };
  if (!/^\d{1,6}$/.test(hours || "0") || !/^\d{1,6}$/.test(minutes || "0")) {
    return {
      ok: false,
      error: "Ange sluttiden med siffror, till exempel 3 timmar och 15 minuter.",
    };
  }
  const h = Number(hours || "0");
  const m = Number(minutes || "0");
  if (h > HOURS_MAX) {
    return { ok: false, error: `Timmar kan vara högst ${HOURS_MAX}.` };
  }
  if (m > 59) return { ok: false, error: "Minuter kan vara högst 59." };
  return { ok: true, durationSeconds: h * 3600 + m * 60 };
}

/** Splits a stored duration back into form values. */
export function durationToInput(seconds: number | null): FinishInput {
  if (seconds === null) return { hours: "", minutes: "" };
  const totalMinutes = Math.round(seconds / 60);
  return {
    hours: String(Math.floor(totalMinutes / 60)),
    minutes: String(totalMinutes % 60),
  };
}

/** 11700 -> '3 tim 15 min'; 3600 -> '1 tim'; 300 -> '5 min'; 0 -> '0 min'. */
export function formatDuration(seconds: number): string {
  const { hours, minutes } = durationToInput(seconds);
  const parts: string[] = [];
  if (hours !== "0") parts.push(`${hours} tim`);
  if (minutes !== "0" || parts.length === 0) parts.push(`${minutes} min`);
  return parts.join(" ");
}
