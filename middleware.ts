import { next } from "@vercel/functions";
import {
  buildSharePreviewHtml,
  isPreviewBot,
  type SharePreviewMeta,
} from "./src/utils/sharePreview";

export const config = { matcher: "/" };

const PROXY_BASE = (
  process.env.VITE_ARCHIVE_PROXY_URL || "https://archive.fly-n.nl"
).replace(/\/$/, "");
const META_TIMEOUT_MS = 4500;

export default async function middleware(request: Request): Promise<Response> {
  const requestUrl = new URL(request.url);
  const articleUrl = requestUrl.searchParams.get("url");
  if (!articleUrl || !isPreviewBot(request.headers.get("user-agent"))) {
    return next();
  }

  const shareUrl = `${requestUrl.origin}/?url=${encodeURIComponent(articleUrl)}`;
  const meta = await fetchMeta(articleUrl);
  return new Response(buildSharePreviewHtml(meta, shareUrl, articleUrl), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": meta
        ? "public, max-age=3600, s-maxage=86400"
        : "public, max-age=300",
    },
  });
}

async function fetchMeta(articleUrl: string): Promise<SharePreviewMeta | null> {
  try {
    const response = await fetch(
      `${PROXY_BASE}/meta?url=${encodeURIComponent(articleUrl)}`,
      { signal: AbortSignal.timeout(META_TIMEOUT_MS) }
    );
    return response.ok ? ((await response.json()) as SharePreviewMeta) : null;
  } catch {
    return null;
  }
}
