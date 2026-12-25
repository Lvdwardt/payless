import { impersonatedGet } from "./impersonated-get";
import { publisherCookie } from "./next-data";

export type PageMeta = {
  title: string;
  description?: string;
  image?: string;
  siteName?: string;
};

// Publishers serve their share tags to Facebook's crawler even behind consent walls.
const CRAWLER_USER_AGENT =
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
const FETCH_TIMEOUT_SECONDS = 6;
const MAX_ATTEMPTS = 2;
const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const MAX_TEXT_LENGTH = 300;

const cache = new Map<string, { meta: PageMeta; expires: number }>();

export function isMetaTarget(target: string): boolean {
  try {
    const url = new URL(target);
    return (
      url.protocol === "https:" &&
      !url.port &&
      url.hostname.includes(".") &&
      !/^[\d.]+$|^\[|localhost$|\.local$|\.internal$/i.test(url.hostname)
    );
  } catch {
    return false;
  }
}

export async function handlePageMeta(request: Request): Promise<Response> {
  const target = new URL(request.url).searchParams.get("url");
  if (!target || !isMetaTarget(target)) {
    return Response.json({ error: "Unsupported url" }, { status: 400 });
  }

  const cached = cache.get(target);
  if (cached && cached.expires > Date.now()) return Response.json(cached.meta);

  try {
    const meta = await fetchPageMeta(new URL(target));
    if (!meta) return Response.json({ error: "No meta found" }, { status: 404 });
    remember(target, meta);
    return Response.json(meta);
  } catch (error) {
    console.error("[meta]", error);
    return Response.json({ error: "Publisher fetch failed" }, { status: 502 });
  }
}

async function fetchPageMeta(url: URL): Promise<PageMeta | null> {
  const cookie = publisherCookie(url.hostname);
  const options = cookie
    ? { cookie }
    : { userAgent: CRAWLER_USER_AGENT, followRedirects: true };

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const page = await impersonatedGet(url.href, {
      ...options,
      timeoutSeconds: FETCH_TIMEOUT_SECONDS,
    });
    if (page.status !== 200) continue;
    return parsePageMeta(page.body);
  }
  return null;
}

function remember(target: string, meta: PageMeta) {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(target, { meta, expires: Date.now() + CACHE_TTL_MS });
}

export function parsePageMeta(html: string): PageMeta | null {
  const headEnd = html.search(/<\/head>/i);
  const head = headEnd === -1 ? html : html.slice(0, headEnd);
  const tags = new Map<string, string>();
  for (const [tag] of head.matchAll(/<meta\s[^>]*>/gi)) {
    const attrs = parseAttributes(tag);
    const key = (attrs.property || attrs.name || "").toLowerCase();
    if (key && attrs.content && !tags.has(key)) tags.set(key, attrs.content);
  }

  const titleTag = head.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
  const title = clean(tags.get("og:title") || tags.get("twitter:title") || titleTag);
  if (!title) return null;

  const image = tags.get("og:image") || tags.get("twitter:image");
  return {
    title,
    description: clean(tags.get("og:description") || tags.get("description")),
    image: image && /^https:\/\//i.test(image) ? decodeEntities(image) : undefined,
    siteName: clean(tags.get("og:site_name")),
  };
}

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? "";
  }
  return attrs;
}

function clean(value: string | undefined): string | undefined {
  const text = value && decodeEntities(value).replace(/\s+/g, " ").trim();
  return text ? text.slice(0, MAX_TEXT_LENGTH) : undefined;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(value: string): string {
  return value.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (entity, code: string) => {
    if (code[0] === "#") {
      const point =
        code[1].toLowerCase() === "x"
          ? parseInt(code.slice(2), 16)
          : parseInt(code.slice(1), 10);
      return point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? entity;
  });
}
