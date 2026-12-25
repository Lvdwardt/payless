import { next } from "@vercel/functions";
import {
  injectSharePreview,
  type SharePreviewMeta,
} from "./src/utils/sharePreview";

export const config = { matcher: "/" };

const PROXY_BASE = (
  process.env.VITE_ARCHIVE_PROXY_URL || "https://archive.fly-n.nl"
).replace(/\/$/, "");
const META_TIMEOUT_MS = 3000;
const SHELL_TIMEOUT_MS = 3000;

// iOS builds link previews with a plain Safari user agent, so every visitor gets the article's tags.
export default async function middleware(request: Request): Promise<Response> {
  const requestUrl = new URL(request.url);
  const articleUrl = requestUrl.searchParams.get("url");
  if (!articleUrl) return next();

  const shareUrl = `${requestUrl.origin}/?url=${encodeURIComponent(articleUrl)}`;
  const [shell, meta] = await Promise.all([
    fetchShell(requestUrl.origin),
    fetchMeta(articleUrl),
  ]);
  if (!shell) return next();

  return new Response(injectSharePreview(shell, meta, shareUrl, articleUrl), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=0, must-revalidate",
    },
  });
}

async function fetchShell(origin: string): Promise<string | null> {
  try {
    const response = await fetch(`${origin}/index.html`, {
      signal: AbortSignal.timeout(SHELL_TIMEOUT_MS),
    });
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  }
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
