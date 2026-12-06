import { afterEach, describe, expect, mock, test } from "bun:test";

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

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("getArchiveLink", () => {
  test("a failed direct fetch asks for a CAPTCHA instead of reporting no link", async () => {
    globalThis.fetch = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;

    const result = await getArchiveLink("https://www.nrc.nl/nieuws/x");

    expect(result.status).toBe("captcha");
  });
});
