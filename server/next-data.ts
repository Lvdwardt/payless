import type {
  MediahuisElement,
  MediahuisField,
  MediahuisStory,
} from "../src/types/mediahuis";

type NextDataSource = {
  cookie: string;
};

// Mediahuis' Cloudflare 403s Bun, Node and Chromium TLS from the VPS; only a Safari fingerprint passes.
const CURL_BIN = process.env.CURL_IMPERSONATE_BIN || "curl_safari270";
const CURL_TIMEOUT_SECONDS = "15";
const MAX_ATTEMPTS = 5;
const RETRY_DELAY_MS = 250;

const SOURCES: Record<string, NextDataSource> = {
  "www.telegraaf.nl": {
    cookie:
      "ciam_db28cc96-9157-408f-bfac-6ef79662b3c5_silent_auth=9999999999999",
  },
  "www.standaard.be": {
    cookie:
      "ciam_544fcad6-4c7f-47fb-8b21-0c8021356f11_silent_auth=9999999999999",
  },
};

const KEPT_ELEMENT_TYPES = new Set([
  "headline",
  "intro",
  "hero_media",
  "sub_head",
  "paragraph",
  "image",
  "gallery",
]);

const buildIds = new Map<string, string>();

export function isNextDataUrl(target: string): boolean {
  try {
    const url = new URL(target);
    return url.protocol === "https:" && url.hostname in SOURCES;
  } catch {
    return false;
  }
}

export async function handleNextData(request: Request): Promise<Response> {
  const target = new URL(request.url).searchParams.get("url");
  if (!target || !isNextDataUrl(target)) {
    return Response.json({ error: "Unsupported url" }, { status: 400 });
  }

  try {
    const story = await fetchStory(new URL(target));
    if (!story) {
      return Response.json({ error: "Story not found" }, { status: 502 });
    }
    return Response.json(story);
  } catch (error) {
    console.error("[next-data]", error);
    return Response.json({ error: "Publisher fetch failed" }, { status: 502 });
  }
}

async function fetchStory(url: URL): Promise<MediahuisStory | null> {
  const { cookie } = SOURCES[url.hostname];
  const statuses: string[] = [];

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    if (attempt > 0) await Bun.sleep(RETRY_DELAY_MS);
    let buildId = buildIds.get(url.hostname);
    if (!buildId) {
      const page = await impersonatedGet(`${url.origin}${url.pathname}`, cookie);
      buildId = page.status === 200 ? parseBuildId(page.body) : "";
      statuses.push(`html:${page.status}`);
      if (!buildId) continue;
      buildIds.set(url.hostname, buildId);
    }

    const data = await impersonatedGet(
      `${url.origin}/_next/data/${buildId}${url.pathname}.json`,
      cookie
    );
    statuses.push(`data:${data.status}`);
    if (data.status === 404) buildIds.delete(url.hostname);
    if (data.status !== 200) continue;

    try {
      return toMediahuisStory(JSON.parse(data.body));
    } catch {
      return null;
    }
  }

  console.warn("[next-data]", url.pathname, statuses.join(" "));
  return null;
}

function parseBuildId(html: string): string {
  return html.match(/"buildId"\s*:\s*"([\w-]+)"/)?.[1] || "";
}

async function impersonatedGet(
  url: string,
  cookie: string
): Promise<{ status: number; body: string }> {
  const proc = Bun.spawn(
    [
      CURL_BIN,
      "-sS",
      "--max-time",
      CURL_TIMEOUT_SECONDS,
      "-b",
      cookie,
      "-w",
      "\n%{http_code}",
      url,
    ],
    { stdout: "pipe", stderr: "pipe" }
  );
  const [output, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (exitCode !== 0) {
    throw new Error(`${CURL_BIN} exited ${exitCode}: ${stderr.trim()}`);
  }
  const split = output.lastIndexOf("\n");
  return {
    status: Number(output.slice(split + 1)),
    body: output.slice(0, split),
  };
}

type RawElement = {
  id?: string;
  type?: string;
  fields?: MediahuisField[];
  children?: string[];
  relation?: {
    fields?: {
      baseWidth?: {
        href_full?: string;
        originalDimensions?: { width?: number; height?: number };
      };
    };
  };
};

type RawContext = {
  title?: string;
  published?: string;
  authors?: { name?: string }[];
  elements?: RawElement[];
};

export function toMediahuisStory(nextData: unknown): MediahuisStory | null {
  const context = (
    nextData as { pageProps?: { data?: { context?: RawContext } } }
  )?.pageProps?.data?.context;
  if (!context || !Array.isArray(context.elements)) return null;

  const elements = context.elements
    .filter((element) => element.id && KEPT_ELEMENT_TYPES.has(element.type || ""))
    .map(toElement);

  return {
    title: context.title || "",
    published: context.published,
    authors: (context.authors || [])
      .map((author) => author.name?.trim() || "")
      .filter(Boolean),
    elements,
  };
}

function toElement(raw: RawElement): MediahuisElement {
  const element: MediahuisElement = {
    id: raw.id as string,
    type: raw.type as string,
    fields: (raw.fields || []).map(({ name, value, annotations }) => ({
      name,
      value,
      annotations,
    })),
  };
  if (raw.children?.length) element.children = raw.children;

  const base = raw.relation?.fields?.baseWidth;
  if (base?.href_full) {
    element.picture = {
      src: base.href_full,
      width: base.originalDimensions?.width,
      height: base.originalDimensions?.height,
    };
  }
  return element;
}
