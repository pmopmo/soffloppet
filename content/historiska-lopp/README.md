# Historiska lopp 1800–1967: content for the agent

This is finished content from the owner (14 December 2026): **32 historical "races"**, all
invented and "approved retroactively". Each one is an old painting or photo of someone
resting on a sofa, given a title, a participant and a short deadpan report in Swedish.

## Files
- **`soffloppet.json`:** a list of 32 objects. Fields: `id` (`arkiv-001`…), `date` (free
  text, e.g. "Omkring 1879"), `year_start`, `year_end`, `title`, `participant`, `report`,
  `retroactive` (true), `fictional` (true), `duration_seconds` (null: no finishing time),
  `credit`, `license`, `license_url`, `source` (Wikimedia Commons page), `image` (remote
  original) and `image_local`.
- **`bilder/arkiv-NNN.jpg`:** downsized local copies. Use these, never hotlink Wikimedia
  (spec: no external resources).
- **`historiska-lopp.md`:** the owner's document as text: intro ("Så läser du arkivet",
  "För publicering") and all entries.

## How to use it
- **Stage 1 (now):** use it as **seed and test data**. Make sure the data model can hold
  these entries:
  - fictional historical events and results without a finishing time;
  - date ranges and fuzzy dates;
  - image credit and licence.

  Load them in a seed or migration, and write tests that read them, including Swedish
  characters and long titles.
- **Later stage, not now:** a "Historiska resultat" archive page. Don't build it before
  the owner approves it.

## Licence rules (must follow whenever an image is shown)
- **Attribution:** show `credit`, `license` and a link to `source` next to every image,
  as the document does.
- **Licence mix:** 25 public domain, 1 CC0, 1 CC BY 4.0, 3 CC BY-SA 4.0
  (arkiv-029–031, Nordiska museet), 1 CC BY-SA 2.0 (arkiv-032).
  - **Attribution required:** the CC BY and CC BY-SA images.
  - **Share-alike:** the CC BY-SA images (keep the licence if the image is changed).
- **arkiv-027 (1943):** "No known restrictions" from the State Library of NSW. Mark it as
  *needs the owner's check before publishing*.
- **Fictional notice:** every entry is fictional (`fictional: true`). Show the "påhittat"
  notice wherever these are presented.
