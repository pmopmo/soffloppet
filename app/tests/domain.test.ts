import { describe, expect, it } from "vitest";
import { formatSwedishDate, formatSwedishDateRange, swedishToday } from "../src/domain/dates";
import { formatEventDate, isRegistrationOpen, type RaceEvent } from "../src/domain/events";
import { escapeHtml, html, raw } from "../src/views/html";

const event: RaceEvent = {
  id: "e",
  slug: "mellandagsvilan-2026",
  title: "Mellandagsvilan 2026",
  kind: "race",
  year: 2026,
  description: "",
  startsOn: "2026-12-26",
  endsOn: "2026-12-31",
  datePrecision: "day",
  dateLabel: null,
  status: "open",
};

describe("Swedish dates", () => {
  it("formats single dates and ranges in Swedish", () => {
    expect(formatSwedishDate("2026-12-26")).toBe("26 december 2026");
    expect(formatSwedishDateRange("2026-12-26", "2026-12-31")).toBe("26–31 december 2026");
    expect(formatSwedishDateRange("2027-03-28", "2027-04-02")).toBe("28 mars – 2 april 2027");
    expect(formatSwedishDateRange("2026-12-30", "2027-01-02")).toBe(
      "30 december 2026 – 2 januari 2027",
    );
  });

  it("uses Swedish time for today's date", () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Sweden (UTC+1).
    expect(swedishToday(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    expect(swedishToday(new Date("2026-12-31T22:30:00Z"))).toBe("2026-12-31");
  });
});

describe("event dates", () => {
  it("shows the stored label for fuzzy dates and a Swedish range otherwise", () => {
    expect(formatEventDate(event)).toBe("26–31 december 2026");
    expect(
      formatEventDate({ ...event, datePrecision: "approximate", dateLabel: "Omkring 1879" }),
    ).toBe("Omkring 1879");
  });
});

describe("registration window", () => {
  it("is open from seeding (before the race) until the last race day, Swedish time", () => {
    expect(isRegistrationOpen(event, new Date("2026-12-17T12:00:00Z"))).toBe(true);
    expect(isRegistrationOpen(event, new Date("2026-12-31T22:59:00Z"))).toBe(true);
    expect(isRegistrationOpen(event, new Date("2026-12-31T23:00:00Z"))).toBe(false);
  });

  it("respects the manual status override", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    expect(isRegistrationOpen({ ...event, status: "closed" }, now)).toBe(false);
    expect(isRegistrationOpen({ ...event, status: "draft" }, now)).toBe(false);
    expect(isRegistrationOpen({ ...event, kind: "historical" }, now)).toBe(false);
  });
});

describe("HTML escaping", () => {
  it("escapes interpolated values but keeps nested templates and raw markup", () => {
    const name = `<script>alert("x")</script> & 'Åsa'`;
    expect(html`<p>${name}</p>`.toString()).toBe(
      "<p>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;Åsa&#39;</p>",
    );
    expect(html`<ul>${["a", "<b>"].map((x) => html`<li>${x}</li>`)}</ul>`.toString()).toBe(
      "<ul><li>a</li><li>&lt;b&gt;</li></ul>",
    );
    expect(html`${raw("<br>")}${null}${undefined}${false}`.toString()).toBe("<br>");
    expect(escapeHtml("ÅÄÖ åäö")).toBe("ÅÄÖ åäö");
  });
});
