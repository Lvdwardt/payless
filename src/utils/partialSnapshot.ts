/**
 * Detects archive snapshots that only hold the top of an article.
 *
 * When archive.today saves a paywalled page (common for AD/DPG premium
 * stories), it stores what the publisher showed a visitor without a
 * subscription: headline, intro, then the subscription wall. The snapshot is
 * real, so it isn't a CAPTCHA or an error, but the rest of the article was
 * never saved and nothing on our side can recover it. We flag it so the reader
 * can say so instead of silently showing a stub.
 *
 * DPG (AD and its regional titles) draws its wall with JavaScript, so a
 * teaser snapshot there has no wall copy at all: headline, intro, byline, then
 * the "Interessant voor jou" trail. Its signal is the "Premium artikel" badge
 * in the article header instead. Full premium stories carry that badge too.
 *
 * Both signals are required. Wall text alone isn't enough: NT and SpoorPro
 * keep the full story in the snapshot and append their wall after it. Short
 * text alone isn't enough either: plenty of news items (AD's 112 briefs) are
 * a few paragraphs long with no paywall at all.
 */

/** Wall copy publishers put where the article stops. Kept specific: DPG's
 * "Lees verder na de advertentie" appears inside full articles. */
const PAYWALL_MARKERS: RegExp[] = [
  /\bword(?:t)? (?:nu )?abonnee\b/i,
  /\b(?:ben je|bent u) al abonnee\b/i,
  /\blees (?:het hele|het volledige|dit hele) artikel\b/i,
  /\babonneer nu\b/i,
  /\balleen (?:voor|beschikbaar voor) abonnees\b/i,
  /\blog in om (?:verder )?te lezen\b/i,
  /\bsubscribe (?:now )?to (?:continue|keep) reading\b/i,
  /\bthis (?:article|story) is (?:only )?(?:available )?(?:for|to) subscribers\b/i,
];

/** Body text (characters) below which a walled snapshot counts as a teaser.
 * Full walled snapshots we've seen run 1.7k+ (NT, SpoorPro). */
export const PARTIAL_MAX_LENGTH = 1200;

/** Visible text of the archived page (`#CONTENT`), without tags or scripts. */
function snapshotText(html: string): string {
  const start = html.search(/id=["']?CONTENT\b/);
  const scoped = start >= 0 ? html.slice(start) : html;
  return scoped
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/\s+/g, " ");
}

/** DPG's premium badge, looked for only inside the story (`#article-content`
 * up to `#article-content-bottom`). "Premium artikel: …" also labels teaser
 * links in the related trails, but those are `<a>`s, not this `<svg>`. */
function hasDpgPremiumBadge(html: string): boolean {
  const start = html.search(/id=["']?article-content["'\s>]/);
  if (start < 0) return false;
  const end = html.indexOf("article-content-bottom", start);
  const story = html.slice(start, end > start ? end : undefined);
  return /<svg\b[^>]*aria-label=["']Premium artikel["']/i.test(story);
}

export function hasPaywallMarker(html: string): boolean {
  if (hasDpgPremiumBadge(html)) return true;
  const text = snapshotText(html);
  return PAYWALL_MARKERS.some((marker) => marker.test(text));
}

/**
 * True when the snapshot ends in a subscription wall and the article text
 * before it is short. `articleLength` is the extracted body length; pass 0 when
 * extraction found too little to work with.
 */
export function isPartialSnapshot(html: string, articleLength: number): boolean {
  return articleLength < PARTIAL_MAX_LENGTH && hasPaywallMarker(html);
}
