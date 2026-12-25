import { describe, expect, test } from "bun:test";
import {
  buildSharePreviewHtml,
  isPreviewBot,
} from "@/utils/sharePreview";
import { isMetaTarget, parsePageMeta } from "../../server/page-meta";

const ARTICLE = "https://www.standaard.be/binnenland/trein/166717983.html";
const SHARE = `https://payless.leonvdw.nl/?url=${encodeURIComponent(ARTICLE)}`;

describe("parsePageMeta", () => {
  test("reads og tags in either attribute order and decodes entities", () => {
    const meta = parsePageMeta(`<html><head>
      <title>Fallback</title>
      <meta property="og:site_name" content="De Standaard" data-next-head=""/>
      <meta content="Treinen &amp; &#8216;miserie&#8217; " property="og:title">
      <meta name='description' content='Kort'>
      <meta property="og:image" content="https://img.example/a.jpg?w=1200&amp;h=630">
      </head><body><meta property="og:title" content="body tag"></body></html>`);
    expect(meta).toEqual({
      title: "Treinen & ‘miserie’",
      description: "Kort",
      image: "https://img.example/a.jpg?w=1200&h=630",
      siteName: "De Standaard",
    });
  });

  test("falls back to <title> and drops non-https images", () => {
    expect(
      parsePageMeta(
        '<head><title> NRC </title><meta property="og:image" content="http://x/a.jpg"></head>'
      )
    ).toEqual({ title: "NRC", description: undefined, image: undefined, siteName: undefined });
  });

  test("returns null without any title", () => {
    expect(parsePageMeta("<head></head>")).toBeNull();
  });
});

describe("isMetaTarget", () => {
  test("only allows public https hosts", () => {
    expect(isMetaTarget(ARTICLE)).toBe(true);
    expect(isMetaTarget("http://www.standaard.be/")).toBe(false);
    expect(isMetaTarget("https://127.0.0.1/")).toBe(false);
    expect(isMetaTarget("https://[::1]/")).toBe(false);
    expect(isMetaTarget("https://localhost/")).toBe(false);
    expect(isMetaTarget("https://example.com:8443/")).toBe(false);
  });
});

describe("isPreviewBot", () => {
  test("matches link-preview crawlers, not browsers", () => {
    expect(
      isPreviewBot(
        "Mozilla/5.0 (Macintosh) AppleWebKit/601.2.4 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0"
      )
    ).toBe(true);
    expect(isPreviewBot("WhatsApp/2.23.20.0 A")).toBe(true);
    expect(
      isPreviewBot(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1"
      )
    ).toBe(false);
    expect(isPreviewBot(null)).toBe(false);
  });
});

describe("buildSharePreviewHtml", () => {
  test("uses the article's own title, image and site", () => {
    const html = buildSharePreviewHtml(
      {
        title: 'Trein "Parijs" <start>',
        description: "Kort",
        image: "https://img.example/a.jpg",
        siteName: "De Standaard",
      },
      SHARE,
      ARTICLE
    );
    expect(html).toContain(
      '<meta property="og:title" content="Trein &quot;Parijs&quot; &lt;start&gt;">'
    );
    expect(html).toContain('<meta property="og:image" content="https://img.example/a.jpg">');
    expect(html).toContain('<meta property="og:site_name" content="PayLess · De Standaard">');
    expect(html).toContain(`<meta property="og:url" content="${SHARE.replace(/&/g, "&amp;")}">`);
  });

  test("falls back to a publisher-named card with the PayLess image", () => {
    const html = buildSharePreviewHtml(null, SHARE, ARTICLE);
    expect(html).toContain(
      '<meta property="og:title" content="Read this standaard.be article on PayLess">'
    );
    expect(html).toContain(
      '<meta property="og:image" content="https://payless.leonvdw.nl/og-image.png">'
    );
  });
});
