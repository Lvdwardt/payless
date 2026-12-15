import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";
import { extractNativeArticle } from "@/utils/extractNativeArticle";
import {
  PARTIAL_MAX_LENGTH,
  hasPaywallMarker,
  isPartialSnapshot,
} from "@/utils/partialSnapshot";

const FIXTURES_DIR = join(import.meta.dir, "__fixtures__", "articles");

function readFixture(name: string): string {
  return readFileSync(join(FIXTURES_DIR, name), "utf-8");
}

function teaserSnapshot(paragraphs: string[], wall: string): string {
  return `<!DOCTYPE html><html><body><div id="CONTENT"><main><article id="article-content">
    <h1>Gemeente trekt miljoenen uit voor nieuwe brug over de Merwede</h1>
    ${paragraphs.map((text) => `<div style="font-size:18px">${text}</div>`).join("")}
    <section><h2>${wall}</h2><a href="/abonneren">Bekijk abonnementen</a>
    <p>Ben je al abonnee? Log in</p></section>
  </article></main></div></body></html>`;
}

const INTRO =
  "De gemeente trekt de komende jaren tientallen miljoenen euro's uit voor een nieuwe brug. Bewoners reageren verdeeld op de plannen, die volgende week in de raad worden besproken.";

describe("isPartialSnapshot", () => {
  test("flags a DPG-style snapshot that stops at the subscription wall", async () => {
    const html = teaserSnapshot([INTRO], "Lees het hele artikel met AD");

    const result = await extractNativeArticle(html, {
      host: "www.ad.nl",
      baseURL: "https://archive.is/AbCdE",
    });
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.article.length).toBeLessThan(PARTIAL_MAX_LENGTH);
    expect(isPartialSnapshot(html, result.article.length)).toBe(true);
  });

  // archive.is/hkyLj: an AD premium story saved without a subscription. DPG
  // draws its wall in JavaScript, so there's no wall copy, only the
  // "Premium artikel" badge above a headline, intro and byline.
  test("flags the real AD premium teaser by its badge", async () => {
    const html = readFixture("ad-mcdonalds-teaser.content.html");
    expect(hasPaywallMarker(html)).toBe(true);

    const result = await extractNativeArticle(html, {
      host: "www.ad.nl",
      baseURL: "https://archive.is/hkyLj",
    });
    const length = result.status === "ok" ? result.article.length : 0;
    expect(length).toBeLessThan(PARTIAL_MAX_LENGTH);
    expect(isPartialSnapshot(html, length)).toBe(true);
  });

  test("ignores 'Premium artikel' on related-story links", () => {
    const html = `<div id="CONTENT"><article id="article-content"><h1>Auto te water</h1><p>${INTRO}</p></article><div id="article-content-bottom"></div><a aria-label="Premium artikel: Iets anders">Iets anders</a></div>`;
    expect(hasPaywallMarker(html)).toBe(false);
  });

  test("flags a walled snapshot whose text was too short to extract", () => {
    const html = teaserSnapshot([], "Word nu abonnee");
    expect(isPartialSnapshot(html, 0)).toBe(true);
  });

  test("does not flag a short article without a wall", () => {
    const html = `<div id="CONTENT"><article><h1>Auto te water</h1><p>${INTRO}</p></article></div>`;
    expect(hasPaywallMarker(html)).toBe(false);
    expect(isPartialSnapshot(html, INTRO.length)).toBe(false);
  });

  test("ignores DPG's in-article 'Lees verder na de advertentie'", () => {
    const html = `<div id="CONTENT"><p>${INTRO}</p><span>Lees verder na de advertentie</span></div>`;
    expect(hasPaywallMarker(html)).toBe(false);
  });

  // NT and SpoorPro snapshots hold the full story and *then* the wall, so the
  // wall alone must not mark them partial.
  for (const [fixture, host, snapshot] of [
    ["nt-merwedebrug.content.html", "www.nt.nl", "0Esa5"],
    ["spoorpro-jantje-lacht.content.html", "www.spoorpro.nl", "RETqq"],
    ["spoorpro-kim-gevolgen.content.html", "www.spoorpro.nl", "Dpzte"],
  ] as const) {
    test(`does not flag the full ${fixture} snapshot`, async () => {
      const html = readFixture(fixture);
      expect(hasPaywallMarker(html)).toBe(true);

      const result = await extractNativeArticle(html, {
        host,
        baseURL: `https://archive.is/${snapshot}`,
      });
      expect(result.status).toBe("ok");
      if (result.status !== "ok") return;

      expect(isPartialSnapshot(html, result.article.length)).toBe(false);
    });
  }

  // Also a premium story (same badge), but archived in full.
  test("does not flag the full AD fixture", async () => {
    const html = readFixture("ad-nl-huwelijk.content.html");
    const result = await extractNativeArticle(html, {
      host: "www.ad.nl",
      baseURL: "https://archive.is/8TX6U",
    });
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(isPartialSnapshot(html, result.article.length)).toBe(false);
  });
});
