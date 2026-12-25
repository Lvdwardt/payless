export type SharePreviewMeta = {
  title: string;
  description?: string;
  image?: string;
  siteName?: string;
};

// iMessage, Signal and Telegram identify as one of these too.
const PREVIEW_BOT_PATTERN =
  /facebookexternalhit|facebot|twitterbot|slackbot|whatsapp|telegrambot|discordbot|linkedinbot|applebot|skypeuripreview|pinterest|redditbot|embedly|iframely|mastodon|bluesky|cardyb|snapchat|viber|microsoftpreview|googlebot|bingbot/i;

export const FALLBACK_PREVIEW_IMAGE = "/og-image.png";

export function isPreviewBot(userAgent: string | null): boolean {
  return !!userAgent && PREVIEW_BOT_PATTERN.test(userAgent);
}

export function publisherName(articleUrl: string): string {
  try {
    return new URL(articleUrl).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function buildSharePreviewHtml(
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

  return `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
${tags
  .map(
    ([attr, key, value]) =>
      `<meta ${attr}="${key}" content="${escapeHtml(value)}">`
  )
  .join("\n")}
<link rel="canonical" href="${escapeHtml(shareUrl)}">
</head>
<body><a href="${escapeHtml(shareUrl)}">${escapeHtml(title)}</a></body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
