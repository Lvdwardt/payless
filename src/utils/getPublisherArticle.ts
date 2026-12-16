import type { NativeArticle } from "@/types/article";
import type { MediahuisStory } from "@/types/mediahuis";
import { getArchiveProxyBase } from "@/utils/archiveProxy";
import { buildMediahuisArticle } from "@/utils/mediahuisArticle";

const MIN_CONTENT_LENGTH = 200;

/** Reads the full story straight from the publisher via the proxy's `/next-data`; `null` means fall back to archive.today. */
export async function getPublisherArticle(
  url: string
): Promise<NativeArticle | null> {
  const base = getArchiveProxyBase();
  if (!base) return null;

  try {
    const response = await fetch(
      `${base}/next-data?url=${encodeURIComponent(url)}`
    );
    if (!response.ok) return null;
    const article = buildMediahuisArticle(
      (await response.json()) as MediahuisStory
    );
    return article && article.length >= MIN_CONTENT_LENGTH ? article : null;
  } catch (error) {
    console.warn("Publisher data fetch failed, using archive", error);
    return null;
  }
}
