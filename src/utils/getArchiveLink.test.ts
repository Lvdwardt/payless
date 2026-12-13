import { afterEach, describe, expect, mock, test } from "bun:test";

process.env.VITE_ARCHIVE_PROXY_URL = "https://proxy.test";

mock.module("@/hooks/useUmami", () => ({
  trackEvent: () => {},
  websiteFromUrl: (url: string) => new URL(url).hostname,
}));
mock.module("@/utils/snapshotCache", () => ({
  getCachedSnapshot: async () => null,
  putCachedSnapshot: async () => {},
}));

const { getArchiveLink } = await import("@/utils/getArchiveLink");

const realFetch = globalThis.fetch;

const RESULTS_PAGE =
  '<a href="https://archive.is/https://www.nrc.nl/"></a><a href="https://archive.is/s7wtK">snapshot</a>';

function stubFetch(direct: () => Response, proxyHtml: string, captcha = false) {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith("https://proxy.test/session")) {
      return Response.json({ sid: "sid-1" });
    }
    if (url.startsWith("https://proxy.test/fetch")) {
      return Response.json({
        status: 200,
        captcha,
        html: proxyHtml,
        challengeUrl: captcha ? "https://proxy.test/solve?x=1" : null,
      });
    }
    return direct();
  }) as unknown as typeof fetch;
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("getArchiveLink", () => {
  test("an empty direct response falls through to the proxy", async () => {
    stubFetch(() => new Response("", { status: 200 }), RESULTS_PAGE);

    const result = await getArchiveLink("https://www.nrc.nl/a");

    expect(result).toEqual({ status: "ok", link: "https://archive.is/s7wtK" });
  });

  test("a failed direct fetch asks for a CAPTCHA instead of reporting no link", async () => {
    stubFetch(() => {
      throw new TypeError("Failed to fetch");
    }, "", true);

    const result = await getArchiveLink("https://www.nrc.nl/b");

    expect(result.status).toBe("captcha");
  });
});
