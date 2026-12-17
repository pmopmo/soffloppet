// Alt text for images (owner's decisions, 2026-12-17):
// - The visible caption under an image shows race content only (title, participant, report).
// - Attribution (credit, licence, source link) goes in a "Bildkällor" list at the bottom of the
//   page, keyed by race number. CC BY / BY-SA allow attribution "in any reasonable manner based
//   on the medium", which a same-page credits list satisfies.
// - So the alt text carries everything about the picture itself that a blind visitor would
//   otherwise miss: what kind of image it is, when, by whom, and what it shows. Licence names
//   and URLs stay in the credits list, where screen readers reach them too.

export interface ImageInfo {
  medium: string;
  description: string;
  credit: string;
}

/** 'Målning, 1800, Jacques-Louis David. Madame Récamier i vit …' */
export function imageAltText(image: ImageInfo, dateText: string): string {
  const description = image.description.trim();
  const sentence = /[.!?]$/.test(description) ? description : `${description}.`;
  // Mid-sentence in Swedish: 'Mars 1967' -> 'mars 1967', 'Omkring 1879' -> 'omkring 1879'.
  const date = dateText.charAt(0).toLocaleLowerCase("sv-SE") + dateText.slice(1);
  return `${image.medium}, ${date}, ${image.credit}. ${sentence}`;
}
