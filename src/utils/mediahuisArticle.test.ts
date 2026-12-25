import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";
import { buildMediahuisArticle } from "@/utils/mediahuisArticle";
import type { MediahuisStory } from "@/types/mediahuis";
import { toMediahuisStory } from "../../server/next-data";

const fixture = JSON.parse(
  readFileSync(
    join(
      import.meta.dir,
      "__fixtures__",
      "articles",
      "telegraaf-cruise.next-data.json"
    ),
    "utf-8"
  )
) as MediahuisStory;

function story(elements: MediahuisStory["elements"]): MediahuisStory {
  return { title: "T", authors: [], elements };
}

describe("buildMediahuisArticle", () => {
  test("renders the full Telegraaf story past the paywall", () => {
    const article = buildMediahuisArticle(fixture);
    expect(article).not.toBeNull();
    if (!article) return;

    expect(article.title).toBe(
      "’Als je zo boekt, betaal je 25 procent minder’: tips om een cruise betaalbaar te houden"
    );
    expect(article.byline).toBe("Rutger Luiten");
    expect(article.content.match(/<p>/g)?.length).toBe(17);
    expect(article.content.match(/<h2>/g)?.length).toBe(8);
    expect(article.content).toContain('data-payless-dek="true"');
    expect(article.content).toContain('data-payless-lead="true"');
    expect(article.textContent).toContain(
      "Bovendien kun je punten sparen door te boeken bij dezelfde maatschappij."
    );
    expect(article.content).toContain(
      "werken met <em>early</em> of <em>late</em> <em>seating</em>"
    );
  });

  test("renders a De Standaard story from the same data shape", () => {
    const standaard = JSON.parse(
      readFileSync(
        join(
          import.meta.dir,
          "__fixtures__",
          "articles",
          "standaard-govolta.next-data.json"
        ),
        "utf-8"
      )
    ) as MediahuisStory;
    const article = buildMediahuisArticle(standaard);
    if (!article) throw new Error("expected article");

    expect(article.byline).toBe("Pieter Van Maele");
    expect(article.content.match(/<p>/g)?.length).toBe(8);
    expect(article.content.match(/<h2>/g)?.length).toBe(2);
    expect(article.content).toContain('data-payless-lead="true"');
    expect(article.textContent).toContain("nog onvoldoende");
  });

  test("renders gallery children in place, once", () => {
    const article = buildMediahuisArticle(fixture);
    if (!article) throw new Error("expected article");
    expect(article.images.length).toBe(12);
    const firstGallerySrc = article.images[1].src;
    expect(article.content.split(firstGallerySrc).length - 1).toBe(1);
    const galleryIndex = article.content.indexOf(firstGallerySrc);
    const secondSubhead = article.content.indexOf("Leeftijd speelt");
    expect(galleryIndex).toBeLessThan(secondSubhead);
  });

  test("renders safe inline links and drops script urls", () => {
    const article = buildMediahuisArticle(
      story([
        {
          id: "p1",
          type: "paragraph",
          fields: [
            {
              name: "paragraph",
              value: "Lees <dit> en dat hier",
              annotations: [
                { index: 0, length: 4, name: "inline_link", value: "https://example.com/a" },
                { index: 0, length: 4, name: "bold", value: "true" },
                { index: 15, length: 3, name: "inline_link", value: "javascript:alert(1)" },
              ],
            },
          ],
        },
      ])
    );
    expect(article?.content).toBe(
      '<p><a href="https://example.com/a"><strong>Lees</strong></a> &lt;dit&gt; en dat hier</p>'
    );
  });

  test("returns null for a story without paragraphs", () => {
    expect(
      buildMediahuisArticle(
        story([{ id: "h", type: "headline", fields: [{ name: "headline", value: "x" }] }])
      )
    ).toBeNull();
  });
});

describe("toMediahuisStory", () => {
  test("keeps body elements and the base-width picture only", () => {
    const trimmed = toMediahuisStory({
      pageProps: {
        data: {
          context: {
            title: "Kop",
            authors: [{ name: " A " }, { name: "" }],
            elements: [
              { id: "r", type: "relation", fields: [] },
              {
                id: "i",
                type: "image",
                fields: [{ name: "caption", value: "c", __typename: "x" }],
                relation: {
                  fields: {
                    baseWidth: {
                      href_full: "https://img/x.jpg",
                      originalDimensions: { width: 2000, height: 1000 },
                    },
                    oneOne: { href_full: "https://img/sq.jpg" },
                  },
                },
              },
            ],
          },
        },
      },
    });
    expect(trimmed).toEqual({
      title: "Kop",
      published: undefined,
      authors: ["A"],
      elements: [
        {
          id: "i",
          type: "image",
          fields: [{ name: "caption", value: "c", annotations: undefined }],
          picture: { src: "https://img/x.jpg", width: 2000, height: 1000 },
        },
      ],
    });
  });

  test("returns null when the page has no story context", () => {
    expect(toMediahuisStory({ pageProps: {} })).toBeNull();
  });
});
