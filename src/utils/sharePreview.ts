export type SharePreviewMeta = {
  title: string;
  description?: string;
  image?: string;
  siteName?: string;
};

export const FALLBACK_PREVIEW_IMAGE = "/og-image.png";

export function publisherName(articleUrl: string): string {
  try {
    return new URL(articleUrl).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

const REPLACED_HEAD_TAGS =
  /<title>[\s\S]*?<\/title>\s*|<meta\s[^>]*(?:property="og:|name="twitter:|name="description")[^>]*>\s*/g;

/** Swaps the app shell's generic title and share tags for the article's, so link previews show the article. */
export function injectSharePreview(
  indexHtml: string,
  meta: SharePreviewMeta | null,
  shareUrl: string,
  articleUrl: string
): string {
  const origin = new URL(shareUrl).origin;
  const publisher = meta?.siteName || publisherName(articleUrl);
  const source = publisher ? `${publisher} article` : "article";
  const title = meta?.title || `Read this ${source} on PayLess`;
  const description =
    meta?.description || `The full ${source}, without the paywall.`;
  const image = meta?.image || `${origin}${FALLBACK_PREVIEW_IMAGE}`;
  const siteName = publisher ? `PayLess · ${publisher}` : "PayLess";

  const tags: [string, string, string][] = [
    ["property", "og:type", "article"],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:image", image],
    ["property", "og:url", shareUrl],
    ["property", "og:site_name", siteName],
    ["name", "description", description],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
    ["name", "twitter:image", image],
  ];

  const previewTags = [
    `<title>${escapeHtml(title)}</title>`,
    ...tags.map(
      ([attr, key, value]) =>
        `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`
    ),
  ].join("\n    ");

  return indexHtml
    .replace(REPLACED_HEAD_TAGS, "")
    .replace("</head>", () => `  ${previewTags}\n  </head>`);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
