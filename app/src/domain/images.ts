// Alt text for images (owner's decisions, 2026-12-17):
// - The visible caption under an image shows race content only (title, participant, report).
// - Attribution (credit, licence, source link) goes in a "Bildkällor" list at the bottom of the
//   page, keyed by race number. CC BY / BY-SA allow attribution "in any reasonable manner based
//   on the medium", which a same-page credits list satisfies.
// - The alt text starts with the pretend race (number, title, participant), explicitly marked
//   as made up so that a blind visitor can tell the invented race from the real facts about the
//   picture (spec: fictional notice wherever these are presented). Then it gives what kind of
//   image it is, when, by whom, and what it shows. The race report is left out: it is in the
//   visible caption, which screen readers read too. Licence names and URLs stay in the credits
//   list.

export interface ImageInfo {
  medium: string;
  description: string;
  credit: string;
}

export interface PretendRace {
  /** Race number in the archive, e.g. 1 for arkiv-001 (shown as "01"). */
  number: number;
  title: string;
  participant: string;
}

const asSentence = (text: string) => {
  const t = text.trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
};

/**
 * 'Påhittat lopp 01, ”Paris Open”, med Madame Récamier. Målning, 1800, Jacques-Louis David.
 *  Madame Récamier i vit …'
 */
export function imageAltText(image: ImageInfo, dateText: string, race?: PretendRace): string {
  // Mid-sentence in Swedish: 'Mars 1967' -> 'mars 1967', 'Omkring 1879' -> 'omkring 1879'.
  const date = dateText.charAt(0).toLocaleLowerCase("sv-SE") + dateText.slice(1);
  const imagePart = `${image.medium}, ${date}, ${image.credit}. ${asSentence(image.description)}`;
  if (!race) return imagePart;
  const number = String(race.number).padStart(2, "0");
  return `Påhittat lopp ${number}, ”${race.title}”, med ${race.participant}. ${imagePart}`;
}
