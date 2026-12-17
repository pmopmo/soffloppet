import { formatSwedishDateRange } from "../domain/dates";
import { pdfResponse } from "../http";
import { renderPdf, type TemplateName } from "../pdf/render";
import { authorize, notFoundPrivate, styleLabel } from "./access";

const FILES: Record<string, TemplateName> = {
  startbevis: "startbevis",
  nummerlapp: "nummerlapp",
  gavobevis: "gavobevis",
};

/** GET /anmalan/:publicId/:file.pdf?token=… (FR-06). Generated on request, never stored. */
export async function pdfDownload(request: Request, env: Env, publicId: string, file: string) {
  const template = FILES[file];
  if (!template) return notFoundPrivate();
  const access = await authorize(request, env, publicId);
  if (!access) return notFoundPrivate();
  const { reg } = access;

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
  });
  // The file name carries no personal data, only the bib number.
  return pdfResponse(bytes, `${file}-${reg.bibNumber}.pdf`);
}
