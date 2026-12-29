import { reportFinish } from "../db/results";
import { canReportFinish, racePhase, validateFinish } from "../domain/results";
import { isSameOriginPost, readSmallForm, redirect, textResponse } from "../http";
import { authorizeToken, notFoundPrivate } from "./access";
import { renderConfirmation } from "./confirmation";

/**
 * POST /anmalan/:publicId/malgang: the participant reports their finish (or corrects the
 * time). The token comes in the form body, like deletion. On success: back to the private
 * page (303), where the diploma is now offered.
 */
export async function reportFinishRoute(
  request: Request,
  env: Env,
  publicId: string,
  now = new Date(),
): Promise<Response> {
  if (!isSameOriginPost(request)) return textResponse("Forbidden", 403);
  const form = await readSmallForm(request);
  if (!form) return textResponse("Unsupported or too large form", 413);

  const access = await authorizeToken(env, publicId, form.get("token") ?? "");
  if (!access) return notFoundPrivate();
  const { reg, token } = access;
  const origin = new URL(request.url).origin;
  const values = { hours: form.get("hours") ?? "", minutes: form.get("minutes") ?? "" };

  if (!canReportFinish(racePhase(reg.eventStartsOn, reg.eventEndsOn, now))) {
    return renderConfirmation(origin, reg, token, {
      status: 409,
      now,
      finish: { values, error: "Loppet har inte startat än. Ligg kvar så länge." },
    });
  }
  const result = validateFinish(values);
  if (!result.ok) {
    return renderConfirmation(origin, reg, token, {
      status: 422,
      now,
      finish: { values, error: result.error },
    });
  }
  if (!(await reportFinish(env.DB, reg.id, result.durationSeconds))) return notFoundPrivate();
  return redirect(`/anmalan/${reg.publicId}?token=${token}#malgang`);
}
