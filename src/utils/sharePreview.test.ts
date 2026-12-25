import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";
import { injectSharePreview } from "@/utils/sharePreview";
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

const SHELL = readFileSync(join(import.meta.dir, "..", "..", "index.html"), "utf-8");

describe("injectSharePreview", () => {
  test("replaces the shell's generic tags with the article's", () => {
    const html = injectSharePreview(
      SHELL,
      {
        title: 'Trein "Parijs" <start> $& $1',
        image: "https://img.example/a.jpg",
        siteName: "De Standaard",
      },
      SHARE,
      ARTICLE
    );
    expect(html).not.toContain("created by LeonvdW");
    expect(html).not.toContain("Skip the paywall");
    expect(html.match(/<title>/g)?.length).toBe(1);
    expect(html.match(/property="og:title"/g)?.length).toBe(1);
    expect(html.match(/name="description"/g)?.length).toBe(1);
    expect(html).toContain("<title>Trein &quot;Parijs&quot; &lt;start&gt; $&amp; $1</title>");
    expect(html).toContain('<meta property="og:image" content="https://img.example/a.jpg" />');
    expect(html).toContain('<meta property="og:site_name" content="PayLess · De Standaard" />');
    expect(html).toContain(`<meta property="og:url" content="${SHARE.replace(/&/g, "&amp;")}" />`);
    expect(html).toContain('<div id="root"></div>');
    expect(html).toContain('<meta name="theme-color" content="#a96cda" />');
  });

  test("falls back to a publisher-named card with the PayLess image", () => {
    const html = injectSharePreview(SHELL, null, SHARE, ARTICLE);
    expect(html).toContain(
      '<meta property="og:title" content="Read this standaard.be article on PayLess" />'
    );
    expect(html).toContain(
      '<meta property="og:image" content="https://payless.leonvdw.nl/og-image.png" />'
    );
  });
});
