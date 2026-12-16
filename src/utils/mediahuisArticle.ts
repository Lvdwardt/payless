import DOMPurify from "isomorphic-dompurify";
import { escapeHtml } from "@/utils/extractNativeArticle";
import type { NativeArticle, NativeArticleImage } from "@/types/article";
import type {
  MediahuisElement,
  MediahuisField,
  MediahuisStory,
  MediahuisTextAnnotation,
} from "@/types/mediahuis";

const MARK_TAGS: Record<string, string> = {
  bold: "strong",
  italic: "em",
  underline: "u",
};

const SAFE_LINK = /^https?:\/\//i;

/** Turns a Mediahuis `/_next/data` story into a `NativeArticle`, or `null` when it has no body text. */
export function buildMediahuisArticle(
  story: MediahuisStory
): NativeArticle | null {
  const byId = new Map(story.elements.map((element) => [element.id, element]));
  const galleryChildren = new Set(
    story.elements.flatMap((element) => element.children || [])
  );

  const blocks: string[] = [];
  const images: NativeArticleImage[] = [];
  const text: string[] = [];
  let headline = "";

  const pushFigure = (element: MediahuisElement, lead = false) => {
    if (!element.picture) return;
    const alt = fieldValue(element, "caption");
    images.push({ src: element.picture.src, alt: alt || undefined });
    blocks.push(renderFigure(element, alt, lead));
  };

  for (const element of story.elements) {
    if (galleryChildren.has(element.id)) continue;

    switch (element.type) {
      case "headline":
        headline = fieldValue(element, "headline");
        break;
      case "intro": {
        const intro = fieldValue(element, "intro");
        if (intro) {
          blocks.push(`<p data-payless-dek="true">${escapeHtml(intro)}</p>`);
          text.push(intro);
        }
        break;
      }
      case "hero_media":
        pushFigure(element, true);
        break;
      case "image":
        pushFigure(element);
        break;
      case "gallery":
        for (const id of element.children || []) {
          const child = byId.get(id);
          if (child) pushFigure(child);
        }
        break;
      case "sub_head": {
        const subhead = fieldValue(element, "subhead");
        if (subhead) {
          blocks.push(`<h2>${escapeHtml(subhead)}</h2>`);
          text.push(subhead);
        }
        break;
      }
      case "paragraph": {
        const field = element.fields.find((f) => f.name === "paragraph");
        if (field?.value?.trim()) {
          blocks.push(`<p>${renderRichText(field)}</p>`);
          text.push(field.value);
        }
        break;
      }
    }
  }

  if (!story.elements.some((element) => element.type === "paragraph")) {
    return null;
  }

  const content = DOMPurify.sanitize(blocks.join(""), {
    ADD_ATTR: ["data-payless-lead", "data-payless-dek"],
  });
  const textContent = text.join(" ").replace(/\s+/g, " ").trim();

  return {
    title: (story.title || headline).trim(),
    byline: story.authors.length ? story.authors.join(", ") : undefined,
    content,
    textContent,
    length: textContent.length,
    images,
  };
}

function fieldValue(element: MediahuisElement, name: string): string {
  return element.fields.find((f) => f.name === name)?.value?.trim() || "";
}

function renderFigure(
  element: MediahuisElement,
  caption: string,
  lead: boolean
): string {
  const picture = element.picture;
  if (!picture) return "";
  const dims =
    picture.width && picture.height && picture.height > 0
      ? ` width="${picture.width}" height="${picture.height}"`
      : "";
  const leadAttr = lead ? ` data-payless-lead="true"` : "";
  const figcaption = caption
    ? `<figcaption>${escapeHtml(caption)}</figcaption>`
    : "";
  return `<figure${leadAttr}><img src="${escapeHtml(picture.src)}" alt="${escapeHtml(caption)}" loading="lazy"${dims} />${figcaption}</figure>`;
}

function isRenderable(annotation: MediahuisTextAnnotation): boolean {
  if (annotation.name === "inline_link") {
    return SAFE_LINK.test(annotation.value || "");
  }
  return annotation.name in MARK_TAGS;
}

function renderRichText(field: MediahuisField): string {
  const value = field.value || "";
  const annotations = (field.annotations || []).filter(isRenderable);
  if (!annotations.length) return escapeHtml(value);

  const cuts = new Set([0, value.length]);
  for (const { index, length } of annotations) {
    cuts.add(Math.max(0, Math.min(value.length, index)));
    cuts.add(Math.max(0, Math.min(value.length, index + length)));
  }
  const bounds = [...cuts].sort((a, b) => a - b);

  let html = "";
  for (let i = 0; i < bounds.length - 1; i++) {
    const start = bounds[i];
    const end = bounds[i + 1];
    const active = annotations.filter(
      (a) => a.index <= start && a.index + a.length >= end
    );
    let segment = escapeHtml(value.slice(start, end));
    for (const mark of active) {
      const tag = MARK_TAGS[mark.name];
      if (tag) segment = `<${tag}>${segment}</${tag}>`;
    }
    const link = active.find((a) => a.name === "inline_link");
    if (link) {
      segment = `<a href="${escapeHtml(link.value || "")}">${segment}</a>`;
    }
    html += segment;
  }
  return html;
}
