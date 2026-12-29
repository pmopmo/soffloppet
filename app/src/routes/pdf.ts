import { formatSwedishDateRange } from "../domain/dates";
import { diplomaAvailable, formatDuration, racePhase } from "../domain/results";
import { htmlResponse, markPrivate, pdfResponse } from "../http";
import { renderPdf, type TemplateName } from "../pdf/render";
import { html } from "../views/html";
import { page } from "../views/layout";
import { authorize, notFoundPrivate, styleLabel } from "./access";

const FILES: Record<string, TemplateName> = {
  startbevis: "startbevis",
  nummerlapp: "nummerlapp",
  gavobevis: "gavobevis",
  diplom: "diplom",
};

/** GET /anmalan/:publicId/:file.pdf?token=… (FR-06). Generated on request, never stored. */
export async function pdfDownload(
  request: Request,
  env: Env,
  publicId: string,
  file: string,
  now = new Date(),
) {
  const template = FILES[file];
  if (!template) return notFoundPrivate();
  const access = await authorize(request, env, publicId);
  if (!access) return notFoundPrivate();
  const { reg, token } = access;

  const finished = reg.result?.status === "finished";
  if (
    template === "diplom" &&
    !diplomaAvailable(finished, racePhase(reg.eventStartsOn, reg.eventEndsOn, now))
  ) {
    // Only reachable with a valid token, so it can say why.
    const body = html`<div class="container stack">
  <h1>Diplomet är inte klart än</h1>
  <p>Diplomet skapas när du har rapporterat målgång, eller när loppet är slut.</p>
  <p><a href="/anmalan/${reg.publicId}?token=${token}#malgang">Till din anmälan</a></p>
</div>`;
    return markPrivate(
      htmlResponse(page({ title: "Diplomet är inte klart", body }), { status: 404 }),
    );
  }

  const style = styleLabel(reg.style);
  const bytes = renderPdf(template, {
    event: reg.eventTitle,
    date: reg.eventDateLabel ?? formatSwedishDateRange(reg.eventStartsOn, reg.eventEndsOn),
    name: reg.displayName,
    bib: String(reg.bibNumber),
    raceClass: reg.raceClassLabel,
    style,
    classStyle: `${reg.raceClassLabel} · ${style}`,
    greeting: reg.greeting,
    ...diplomaText(finished, reg.result?.durationSeconds ?? null),
    // Only the gift certificate carries the private link (as QR code and text), so the
    // recipient can report their finish and fetch their own prints.
    ...(template === "gavobevis" ? giftLink(request, reg.publicId, token) : {}),
  });
  // The file name carries no personal data, only the bib number.
  return pdfResponse(bytes, `${file}-${reg.bibNumber}.pdf`);
}

/** The diploma's result lines: finished (with or without a time) or still in the race. */
function diplomaText(finished: boolean, durationSeconds: number | null) {
  if (!finished) {
    return { statement: "befinner sig fortfarande i", time: "Pågående", placing: "Ej fastställd" };
  }
  return {
    statement: "har fullföljt",
    time: durationSeconds === null ? "Ingen tid angiven" : formatDuration(durationSeconds),
    placing: "Delad förstaplats",
  };
}

function giftLink(request: Request, publicId: string, token: string) {
  const link = `${new URL(request.url).origin}/anmalan/${publicId}?token=${token}`;
  return { qr: link, link };
}
